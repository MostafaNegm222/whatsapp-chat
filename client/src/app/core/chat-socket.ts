import { InjectionToken } from '@angular/core';
import { io } from 'socket.io-client';
import { environment } from '../../environments/environment';

export interface SocketAck {
  ok: boolean;
  message?: ChatMessageLike;
  error?: string;
}

export interface ChatMessageLike {
  id: string;
  conversationId: string;
  body: string;
  createdAt: string;
  sender: { id: string; username: string; displayName: string; email: string };
}

export interface ChatSocket {
  connected: boolean;
  on(event: string, handler: (...args: any[]) => void): void;
  emit(event: string, payload: unknown, ack?: (...args: any[]) => void): void;
  disconnect(): void;
}

export type SocketFactory = (token: string) => ChatSocket;

export const SOCKET_FACTORY = new InjectionToken<SocketFactory>('SOCKET_FACTORY', {
  providedIn: 'root',
  factory: () => (token: string) =>
    io(environment.apiUrl, {
      auth: { token },
      transports: ['websocket', 'polling'],
    }) as unknown as ChatSocket,
});
