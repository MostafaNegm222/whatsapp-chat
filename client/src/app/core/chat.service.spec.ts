import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { environment } from '../../environments/environment';
import { ChatSocket, SOCKET_FACTORY } from './chat-socket';
import { ChatService } from './chat.service';
import { ChatMessage, Conversation } from './models';

class FakeSocket implements ChatSocket {
  connected = true;
  disconnected = false;
  readonly emitted: { event: string; payload: unknown }[] = [];
  private readonly handlers = new Map<string, ((...args: unknown[]) => void)[]>();
  private readonly acks: ((...args: unknown[]) => void)[] = [];

  on(event: string, handler: (...args: never[]) => void): void {
    const list = this.handlers.get(event) ?? [];
    list.push(handler as (...args: unknown[]) => void);
    this.handlers.set(event, list);
  }

  emit(event: string, payload: unknown, ack?: (...args: never[]) => void): void {
    this.emitted.push({ event, payload });
    if (ack) this.acks.push(ack as (...args: unknown[]) => void);
  }

  disconnect(): void {
    this.connected = false;
    this.disconnected = true;
  }

  fire(event: string, payload?: unknown): void {
    (this.handlers.get(event) ?? []).forEach((handler) => handler(payload));
  }

  answerLastAck(ack: unknown): void {
    const handler = this.acks.pop();
    if (handler) handler(ack);
  }
}

const message = (id: string, body: string, conversationId = 'conv-1'): ChatMessage => ({
  id,
  conversationId,
  body,
  createdAt: new Date().toISOString(),
  sender: { id: 'user-1', username: 'mona', displayName: 'Mona', email: 'mona@example.com' },
});

const conversation: Conversation = {
  id: 'conv-1',
  participants: ['user-1', 'user-2'],
  otherParticipant: {
    id: 'user-2',
    username: 'hazem',
    displayName: 'Hazem',
    email: 'hazem@example.com',
  },
  lastMessage: null,
  lastMessageAt: new Date().toISOString(),
};

describe('ChatService', () => {
  let service: ChatService;
  let http: HttpTestingController;
  let socket: FakeSocket;
  let factoryTokens: string[];

  beforeEach(() => {
    localStorage.setItem('chat.token', 'test-token');
    socket = new FakeSocket();
    factoryTokens = [];

    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        {
          provide: SOCKET_FACTORY,
          useValue: (token: string) => {
            factoryTokens.push(token);
            return socket;
          },
        },
      ],
    });

    service = TestBed.inject(ChatService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    http.verify();
    localStorage.clear();
  });

  it('opens one socket with the stored token and follows the connection state', () => {
    service.connect();
    service.connect();

    expect(factoryTokens).toEqual(['test-token']);
    expect(service.connectionState()).toBe('connecting');

    socket.fire('connect');
    expect(service.connectionState()).toBe('online');

    socket.fire('disconnect');
    expect(service.connectionState()).toBe('offline');
  });

  it('adds an incoming message once, even when the server emits it twice', () => {
    service.connect();
    service.upsertConversation(conversation);

    const incoming = message('msg-1', 'hello');
    socket.fire('message:new', incoming);
    socket.fire('message:new', incoming);

    expect(service.messagesByConversation()['conv-1'].map((item) => item.id)).toEqual(['msg-1']);
    expect(service.conversations()[0].lastMessage?.body).toBe('hello');
  });

  it('sends through the socket and stores the message the server acknowledges', () => {
    service.connect();
    service.upsertConversation(conversation);

    let sent: ChatMessage | undefined;
    service.sendMessage('conv-1', '  hi there  ').subscribe((value: ChatMessage) => (sent = value));

    expect(socket.emitted[0]).toEqual({
      event: 'message:send',
      payload: { conversationId: 'conv-1', body: 'hi there' },
    });

    socket.answerLastAck({ ok: true, message: message('msg-2', 'hi there') });

    expect(sent?.id).toBe('msg-2');
    expect(service.messagesByConversation()['conv-1'].length).toBe(1);
  });

  it('reports a failed socket send to the caller', () => {
    service.connect();
    let failure: Error | undefined;
    service.sendMessage('conv-1', 'nope').subscribe({ error: (error: Error) => (failure = error) });

    socket.answerLastAck({ ok: false, error: 'Conversation not found' });

    expect(failure?.message).toBe('Conversation not found');
  });

  it('falls back to HTTP when the socket is offline', () => {
    service.connect();
    socket.connected = false;

    let sent: ChatMessage | undefined;
    service.sendMessage('conv-1', 'offline send').subscribe((value: ChatMessage) => (sent = value));

    const request = http.expectOne(`${environment.apiUrl}/api/conversations/conv-1/messages`);
    expect(request.request.method).toBe('POST');
    expect(request.request.body).toEqual({ body: 'offline send' });
    request.flush({ message: message('msg-3', 'offline send') });

    expect(sent?.id).toBe('msg-3');
    expect(service.messagesByConversation()['conv-1'].length).toBe(1);
  });

  it('loads conversations from the API', () => {
    let loaded: Conversation[] | undefined;
    service.loadConversations().subscribe((value: Conversation[]) => (loaded = value));

    const request = http.expectOne(`${environment.apiUrl}/api/conversations`);
    request.flush({ conversations: [conversation] });

    expect(loaded?.length).toBe(1);
    expect(service.conversations()[0].otherParticipant?.username).toBe('hazem');
  });

  it('keeps a loaded history in time order and merges a message that arrived first', () => {
    const early = message('msg-a', 'first');
    early.createdAt = '2026-01-01T10:00:00.000Z';
    const late = message('msg-b', 'second');
    late.createdAt = '2026-01-01T10:01:00.000Z';

    service.connect();
    socket.fire('message:new', late);

    service.loadMessages('conv-1').subscribe();
    http.expectOne(`${environment.apiUrl}/api/conversations/conv-1/messages`).flush({
      messages: [early],
    });

    expect(service.messagesByConversation()['conv-1'].map((item) => item.body)).toEqual([
      'first',
      'second',
    ]);
  });
});
