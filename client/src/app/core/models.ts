export interface User {
  id: string;
  username: string;
  displayName: string;
  email: string;
  createdAt?: string;
}

export interface ChatMessage {
  id: string;
  conversationId: string;
  body: string;
  createdAt: string;
  sender: User;
}

export interface Conversation {
  id: string;
  participants: string[];
  otherParticipant: User | null;
  lastMessage: ChatMessage | null;
  lastMessageAt: string;
  currentUserId?: string | null;
}

export interface AuthResponse {
  token: string;
  user: User;
}

export type ConnectionState = 'offline' | 'connecting' | 'online';
