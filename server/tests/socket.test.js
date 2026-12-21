const http = require('http');
const { io: createClient } = require('socket.io-client');
const { app, request, signupUser, auth } = require('./helpers');
const { initSockets } = require('../src/sockets/chat.socket');
const Message = require('../src/models/message');

let httpServer;
let ioServer;
let baseUrl;

beforeAll(async () => {
  httpServer = http.createServer(app);
  ioServer = initSockets(httpServer, { clientOrigins: ['*'] });
  await new Promise((resolve) => {
    httpServer.listen(0, () => {
      baseUrl = `http://127.0.0.1:${httpServer.address().port}`;
      resolve();
    });
  });
});

afterAll(async () => {
  if (ioServer) ioServer.close();
  await new Promise((resolve) => (httpServer ? httpServer.close(resolve) : resolve()));
});

function connect(token) {
  return createClient(baseUrl, {
    auth: { token },
    transports: ['websocket'],
    forceNew: true,
    reconnection: false,
  });
}

function waitFor(socket, event, timeoutMs = 5000) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`Timed out waiting for ${event}`)), timeoutMs);
    socket.once(event, (payload) => {
      clearTimeout(timer);
      resolve(payload);
    });
  });
}

function waitForConnection(socket) {
  return new Promise((resolve, reject) => {
    socket.once('connect', resolve);
    socket.once('connect_error', (error) => reject(error));
  });
}

async function pair() {
  const alice = await signupUser({ username: 'alice', email: 'alice@example.com' });
  const bob = await signupUser({ username: 'bob', email: 'bob@example.com' });
  const conversation = (
    await request(app).post('/api/conversations').set(auth(alice.token)).send({ participantId: bob.user.id })
  ).body.conversation;
  return { alice, bob, conversation };
}

describe('socket authentication', () => {
  test('refuses a connection without a token', async () => {
    const socket = connect(undefined);
    await expect(waitForConnection(socket)).rejects.toThrow(/token/i);
    socket.close();
  });

  test('refuses a connection with a forged token', async () => {
    const socket = connect('forged.token.value');
    await expect(waitForConnection(socket)).rejects.toThrow(/token/i);
    socket.close();
  });

  test('accepts a connection with a real token', async () => {
    const { alice } = await pair();
    const socket = connect(alice.token);
    await waitForConnection(socket);
    expect(socket.connected).toBe(true);
    socket.close();
  });
});

describe('real-time delivery', () => {
  test('a message sent by one user arrives instantly for the other and is stored', async () => {
    const { alice, bob, conversation } = await pair();
    const aliceSocket = connect(alice.token);
    const bobSocket = connect(bob.token);
    await Promise.all([waitForConnection(aliceSocket), waitForConnection(bobSocket)]);

    const received = waitFor(bobSocket, 'message:new');
    const ack = await new Promise((resolve) =>
      aliceSocket.emit('message:send', { conversationId: conversation.id, body: 'hello bob' }, resolve),
    );

    expect(ack.ok).toBe(true);
    const delivered = await received;
    expect(delivered.body).toBe('hello bob');
    expect(delivered.sender.username).toBe('alice');
    expect(delivered.id).toBe(ack.message.id);

    const stored = await Message.findById(delivered.id);
    expect(stored.body).toBe('hello bob');

    aliceSocket.close();
    bobSocket.close();
  });

  test('a user who is not in the conversation cannot send into it', async () => {
    const { alice, conversation } = await pair();
    const eve = await signupUser({ username: 'eve', email: 'eve@example.com' });
    const eveSocket = connect(eve.token);
    await waitForConnection(eveSocket);

    const ack = await new Promise((resolve) =>
      eveSocket.emit('message:send', { conversationId: conversation.id, body: 'sneaky' }, resolve),
    );

    expect(ack.ok).toBe(false);
    expect(await Message.countDocuments({ conversation: conversation.id })).toBe(0);
    eveSocket.close();
  });

  test('an empty message is refused over the socket too', async () => {
    const { alice, conversation } = await pair();
    const aliceSocket = connect(alice.token);
    await waitForConnection(aliceSocket);

    const ack = await new Promise((resolve) =>
      aliceSocket.emit('message:send', { conversationId: conversation.id, body: '   ' }, resolve),
    );

    expect(ack.ok).toBe(false);
    expect(await Message.countDocuments()).toBe(0);
    aliceSocket.close();
  });
});
