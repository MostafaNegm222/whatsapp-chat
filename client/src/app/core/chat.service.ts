import { HttpClient } from '@angular/common/http';
import { Injectable, computed, inject, signal } from '@angular/core';
import { Observable, map, tap } from 'rxjs';
import { environment } from '../../environments/environment';
import { AuthService } from './auth.service';
import { ChatSocket, SOCKET_FACTORY, SocketAck } from './chat-socket';
import { ChatMessage, ConnectionState, Conversation, User } from './models';

@Injectable({ providedIn: 'root' })
export class ChatService {
  private readonly http = inject(HttpClient);
  private readonly auth = inject(AuthService);
  private readonly socketFactory = inject(SOCKET_FACTORY);
  private socket: ChatSocket | null = null;

  readonly conversations = signal<Conversation[]>([]);
  readonly messagesByConversation = signal<Record<string, ChatMessage[]>>({});
  readonly activeConversationId = signal<string | null>(null);
  readonly connectionState = signal<ConnectionState>('offline');
  readonly lastError = signal<string | null>(null);

  readonly activeConversation = computed(() => {
    const id = this.activeConversationId();
    return id ? this.conversations().find((conversation) => conversation.id === id) ?? null : null;
  });

  readonly activeMessages = computed(() => {
    const id = this.activeConversationId();
    return id ? this.messagesByConversation()[id] ?? [] : [];
  });

  connect(): void {
    const token = this.auth.token();
    if (!token || this.socket) return;

    const socket = this.socketFactory(token);
    this.socket = socket;
    this.connectionState.set('connecting');

    socket.on('connect', () => this.connectionState.set('online'));
    socket.on('disconnect', () => this.connectionState.set('offline'));
    socket.on('connect_error', () => {
      this.connectionState.set('offline');
      this.lastError.set('Live connection lost. Reload to reconnect.');
    });
    socket.on('message:new', (message: ChatMessage) => this.receiveMessage(message));
    socket.on('conversation:new', (conversation: Conversation) =>
      this.upsertConversation(conversation),
    );
  }

  disconnect(): void {
    this.socket?.disconnect();
    this.socket = null;
    this.connectionState.set('offline');
  }

  loadConversations(): Observable<Conversation[]> {
    return this.http.get<{ conversations: Conversation[] }>(`${environment.apiUrl}/api/conversations`).pipe(
      tap((response: { conversations: Conversation[] }) => this.conversations.set(response.conversations)),
      map((response: { conversations: Conversation[] }) => response.conversations),
    );
  }

  startConversation(participantId: string): Observable<Conversation> {
    return this.http
      .post<{ conversation: Conversation }>(`${environment.apiUrl}/api/conversations`, {
        participantId,
      })
      .pipe(
        map((response: { conversation: Conversation }) => response.conversation),
        tap((conversation: Conversation) => this.upsertConversation(conversation)),
      );
  }

  openConversation(conversationId: string): void {
    this.activeConversationId.set(conversationId);
    this.socket?.emit('conversation:join', { conversationId });
    if (!this.messagesByConversation()[conversationId]) {
      this.loadMessages(conversationId).subscribe({
        error: () => this.lastError.set('Could not load this conversation'),
      });
    }
  }

  loadMessages(conversationId: string): Observable<ChatMessage[]> {
    return this.http
      .get<{ messages: ChatMessage[] }>(
        `${environment.apiUrl}/api/conversations/${conversationId}/messages`,
      )
      .pipe(
        map((response: { messages: ChatMessage[] }) => response.messages),
        tap((messages: ChatMessage[]) => {
          this.messagesByConversation.update((current) => ({
            ...current,
            [conversationId]: this.mergeById(messages, current[conversationId] ?? []),
          }));
        }),
      );
  }

  sendMessage(conversationId: string, body: string): Observable<ChatMessage> {
    const trimmed = body.trim();
    const socket = this.socket;

    if (socket && socket.connected) {
      return new Observable<ChatMessage>((subscriber) => {
        socket.emit('message:send', { conversationId, body: trimmed }, (ack: SocketAck) => {
          if (ack && ack.ok && ack.message) {
            this.receiveMessage(ack.message as ChatMessage);
            subscriber.next(ack.message as ChatMessage);
            subscriber.complete();
            return;
          }
          subscriber.error(new Error(ack?.error ?? 'Could not send the message'));
        });
      });
    }

    return this.http
      .post<{ message: ChatMessage }>(
        `${environment.apiUrl}/api/conversations/${conversationId}/messages`,
        { body: trimmed },
      )
      .pipe(
        map((response: { message: ChatMessage }) => response.message),
        tap((message: ChatMessage) => this.receiveMessage(message)),
      );
  }

  searchUsers(term: string): Observable<User[]> {
    const query = term ? `?search=${encodeURIComponent(term)}` : '';
    return this.http
      .get<{ users: User[] }>(`${environment.apiUrl}/api/users${query}`)
      .pipe(map((response: { users: User[] }) => response.users));
  }

  receiveMessage(message: ChatMessage): void {
    const conversationId = message.conversationId;

    this.messagesByConversation.update((current) => {
      const existing = current[conversationId] ?? [];
      if (existing.some((item) => item.id === message.id)) return current;
      return { ...current, [conversationId]: [...existing, message] };
    });

    this.conversations.update((current) => {
      const index = current.findIndex((conversation) => conversation.id === conversationId);
      if (index === -1) return current;
      const updated = { ...current[index], lastMessage: message, lastMessageAt: message.createdAt };
      const rest = current.filter((conversation) => conversation.id !== conversationId);
      return [updated, ...rest];
    });
  }

  upsertConversation(conversation: Conversation): void {
    this.conversations.update((current) => {
      const exists = current.some((item) => item.id === conversation.id);
      if (exists) {
        return current.map((item) => (item.id === conversation.id ? conversation : item));
      }
      return [conversation, ...current];
    });
  }

  private mergeById(incoming: ChatMessage[], existing: ChatMessage[]): ChatMessage[] {
    const byId = new Map<string, ChatMessage>();
    [...incoming, ...existing].forEach((message) => byId.set(message.id, message));
    return [...byId.values()].sort(
      (first, second) => new Date(first.createdAt).getTime() - new Date(second.createdAt).getTime(),
    );
  }
}
