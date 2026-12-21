const { app, request, signupUser, auth } = require('./helpers');
const Message = require('../src/models/message');
const Conversation = require('../src/models/conversation');

async function startConversation(firstToken, secondUserId) {
  const response = await request(app)
    .post('/api/conversations')
    .set(auth(firstToken))
    .send({ participantId: secondUserId });
  return response;
}

describe('direct conversations', () => {
  test('creates one conversation per pair, not one per request', async () => {
    const alice = await signupUser({ username: 'alice', email: 'alice@example.com' });
    const bob = await signupUser({ username: 'bob', email: 'bob@example.com' });

    const first = await startConversation(alice.token, bob.user.id);
    const second = await startConversation(alice.token, bob.user.id);
    const fromOtherSide = await startConversation(bob.token, alice.user.id);

    expect(first.status).toBe(201);
    expect(second.status).toBe(200);
    expect(second.body.conversation.id).toBe(first.body.conversation.id);
    expect(fromOtherSide.body.conversation.id).toBe(first.body.conversation.id);
    expect(await Conversation.countDocuments()).toBe(1);
  });

  test('lists the conversation for both participants with the other person attached', async () => {
    const alice = await signupUser({ username: 'alice', email: 'alice@example.com' });
    const bob = await signupUser({ username: 'bob', email: 'bob@example.com' });
    await startConversation(alice.token, bob.user.id);

    const list = await request(app).get('/api/conversations').set(auth(bob.token));

    expect(list.status).toBe(200);
    expect(list.body.conversations).toHaveLength(1);
    expect(list.body.conversations[0].otherParticipant.username).toBe('alice');
  });
});

describe('messages', () => {
  test('persists a message and returns it in the history in order', async () => {
    const alice = await signupUser({ username: 'alice', email: 'alice@example.com' });
    const bob = await signupUser({ username: 'bob', email: 'bob@example.com' });
    const conversation = (await startConversation(alice.token, bob.user.id)).body.conversation;

    const sent = await request(app)
      .post(`/api/conversations/${conversation.id}/messages`)
      .set(auth(alice.token))
      .send({ body: '  first message  ' });

    expect(sent.status).toBe(201);
    expect(sent.body.message.body).toBe('first message');

    await request(app)
      .post(`/api/conversations/${conversation.id}/messages`)
      .set(auth(bob.token))
      .send({ body: 'second message' });

    const history = await request(app)
      .get(`/api/conversations/${conversation.id}/messages`)
      .set(auth(bob.token));

    expect(history.status).toBe(200);
    expect(history.body.messages.map((message) => message.body)).toEqual([
      'first message',
      'second message',
    ]);
    expect(history.body.messages[0].sender.username).toBe('alice');
    expect(await Message.countDocuments({ conversation: conversation.id })).toBe(2);
  });

  test('history survives a fresh read after reconnect (persisted, not in memory)', async () => {
    const alice = await signupUser({ username: 'alice', email: 'alice@example.com' });
    const bob = await signupUser({ username: 'bob', email: 'bob@example.com' });
    const conversation = (await startConversation(alice.token, bob.user.id)).body.conversation;

    await request(app)
      .post(`/api/conversations/${conversation.id}/messages`)
      .set(auth(alice.token))
      .send({ body: 'stored in mongo' });

    const stored = await Message.findOne({ conversation: conversation.id });
    expect(stored.body).toBe('stored in mongo');

    const reread = await request(app)
      .get(`/api/conversations/${conversation.id}/messages`)
      .set(auth(alice.token));
    expect(reread.body.messages[0].body).toBe('stored in mongo');
  });

  test('refuses an empty message', async () => {
    const alice = await signupUser({ username: 'alice', email: 'alice@example.com' });
    const bob = await signupUser({ username: 'bob', email: 'bob@example.com' });
    const conversation = (await startConversation(alice.token, bob.user.id)).body.conversation;

    const response = await request(app)
      .post(`/api/conversations/${conversation.id}/messages`)
      .set(auth(alice.token))
      .send({ body: '   ' });

    expect(response.status).toBe(400);
    expect(await Message.countDocuments()).toBe(0);
  });

  test('keeps outsiders out of the conversation', async () => {
    const alice = await signupUser({ username: 'alice', email: 'alice@example.com' });
    const bob = await signupUser({ username: 'bob', email: 'bob@example.com' });
    const eve = await signupUser({ username: 'eve', email: 'eve@example.com' });
    const conversation = (await startConversation(alice.token, bob.user.id)).body.conversation;

    const read = await request(app)
      .get(`/api/conversations/${conversation.id}/messages`)
      .set(auth(eve.token));
    const write = await request(app)
      .post(`/api/conversations/${conversation.id}/messages`)
      .set(auth(eve.token))
      .send({ body: 'let me in' });

    expect(read.status).toBe(403);
    expect(write.status).toBe(403);
    expect(await Message.countDocuments()).toBe(0);
  });

  test('requires a token to read history', async () => {
    const alice = await signupUser({ username: 'alice', email: 'alice@example.com' });
    const bob = await signupUser({ username: 'bob', email: 'bob@example.com' });
    const conversation = (await startConversation(alice.token, bob.user.id)).body.conversation;

    const response = await request(app).get(`/api/conversations/${conversation.id}/messages`);
    expect(response.status).toBe(401);
  });
});

describe('GET /api/users', () => {
  test('lists other users and never the caller', async () => {
    const alice = await signupUser({ username: 'alice', email: 'alice@example.com' });
    await signupUser({ username: 'bob', email: 'bob@example.com' });

    const response = await request(app).get('/api/users').set(auth(alice.token));

    expect(response.status).toBe(200);
    expect(response.body.users.map((user) => user.username)).toEqual(['bob']);
  });
});
