import { DatePipe } from '@angular/common';
import { Component, DestroyRef, ElementRef, OnInit, effect, inject, signal, viewChild } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { AuthService } from '../../core/auth.service';
import { ChatService } from '../../core/chat.service';
import { ChatMessage, Conversation, User } from '../../core/models';

@Component({
  selector: 'app-chat',
  imports: [FormsModule, DatePipe],
  template: `
    <div class="layout">
      <aside class="sidebar">
        <header class="me">
          <span class="avatar">{{ initials(auth.user()?.displayName ?? '') }}</span>
          <span class="who">
            <strong>{{ auth.user()?.displayName ?? 'You' }}</strong>
            <small>&#64;{{ auth.user()?.username ?? '' }}</small>
          </span>
          <button class="ghost" type="button" (click)="auth.logout()">Log out</button>
        </header>

        <button class="new-chat" type="button" (click)="toggleSearch()">
          {{ showSearch() ? 'Close' : 'New chat' }}
        </button>

        @if (showSearch()) {
          <div class="search">
            <input
              name="search"
              [(ngModel)]="searchTerm"
              (ngModelChange)="search()"
              placeholder="Search people"
              autocomplete="off"
            />
            <ul>
              @for (person of searchResults(); track person.id) {
                <li>
                  <button type="button" (click)="startWith(person)">
                    <span class="avatar small">{{ initials(person.displayName) }}</span>
                    <span class="who">
                      <strong>{{ person.displayName }}</strong>
                      <small>&#64;{{ person.username }}</small>
                    </span>
                  </button>
                </li>
              } @empty {
                <li class="hint">No other accounts match.</li>
              }
            </ul>
          </div>
        }

        <ul class="conversations">
          @for (conversation of conversations(); track conversation.id) {
            <li>
              <button
                type="button"
                [class.active]="conversation.id === activeId()"
                (click)="open(conversation)"
              >
                <span class="avatar small">{{ initials(name(conversation)) }}</span>
                <span class="who">
                  <strong>{{ name(conversation) }}</strong>
                  <small>{{ conversation.lastMessage?.body ?? 'No messages yet' }}</small>
                </span>
                @if (conversation.lastMessage) {
                  <time>{{ conversation.lastMessage.createdAt | date: 'HH:mm' }}</time>
                }
              </button>
            </li>
          } @empty {
            <li class="hint">No conversations yet. Use "New chat".</li>
          }
        </ul>
      </aside>

      <main class="thread">
        @if (activeConversation(); as conversation) {
          <header class="thread-header">
            <span class="avatar small">{{ initials(name(conversation)) }}</span>
            <strong>{{ name(conversation) }}</strong>
            <span class="state" [class.online]="connection() === 'online'">
              {{ connection() === 'online' ? 'live' : connection() }}
            </span>
          </header>

          <div class="messages" #scroller>
            @for (message of messages(); track message.id) {
              <article class="bubble" [class.mine]="message.sender.id === auth.user()?.id">
                <p>{{ message.body }}</p>
                <time>{{ message.createdAt | date: 'HH:mm' }}</time>
              </article>
            } @empty {
              <p class="hint">No messages yet. Say hello.</p>
            }
          </div>

          <form class="composer" (ngSubmit)="send()">
            <input
              name="draft"
              [(ngModel)]="draft"
              placeholder="Type a message"
              autocomplete="off"
            />
            <button type="submit" [disabled]="!draft.trim()">Send</button>
          </form>
        } @else {
          <div class="placeholder">
            <h1>Pick a conversation</h1>
            <p>Start a new chat to try the real-time flow in two browsers.</p>
          </div>
        }

        @if (error()) {
          <p class="error">{{ error() }}</p>
        }
      </main>
    </div>
  `,
  styles: [
    `
      .layout {
        display: grid;
        grid-template-columns: 320px 1fr;
        height: 100dvh;
        background: #eef6f1;
      }
      .sidebar {
        display: flex;
        flex-direction: column;
        border-right: 1px solid #d7e6dd;
        background: #fff;
        overflow-y: auto;
      }
      .me {
        display: flex;
        align-items: center;
        gap: 0.65rem;
        padding: 0.9rem 1rem;
        border-bottom: 1px solid #e6f0ea;
      }
      .who {
        display: flex;
        flex-direction: column;
        line-height: 1.2;
        overflow: hidden;
      }
      .who small {
        color: #6b8378;
        font-size: 0.75rem;
        white-space: nowrap;
        overflow: hidden;
        text-overflow: ellipsis;
      }
      .avatar {
        display: grid;
        place-items: center;
        width: 2.2rem;
        height: 2.2rem;
        border-radius: 50%;
        background: #128c7e;
        color: #fff;
        font-size: 0.85rem;
        font-weight: 600;
        flex: 0 0 auto;
      }
      .avatar.small {
        width: 1.9rem;
        height: 1.9rem;
        font-size: 0.75rem;
      }
      .ghost {
        margin-left: auto;
        border: 1px solid #cfe0d7;
        background: transparent;
        border-radius: 8px;
        padding: 0.35rem 0.6rem;
        font-size: 0.75rem;
        color: #37514a;
        cursor: pointer;
      }
      .new-chat {
        margin: 0.8rem 1rem;
        padding: 0.6rem;
        border: 0;
        border-radius: 10px;
        background: #25d366;
        color: #073b32;
        font-weight: 600;
        cursor: pointer;
      }
      .search {
        padding: 0 1rem 0.8rem;
      }
      .search input {
        width: 100%;
        padding: 0.55rem 0.7rem;
        border: 1px solid #cfe0d7;
        border-radius: 9px;
        font-size: 0.85rem;
      }
      .search ul,
      .conversations {
        list-style: none;
        margin: 0;
        padding: 0;
      }
      .search button,
      .conversations button {
        display: flex;
        align-items: center;
        gap: 0.6rem;
        width: 100%;
        padding: 0.6rem 0.5rem;
        border: 0;
        border-radius: 10px;
        background: transparent;
        text-align: left;
        cursor: pointer;
      }
      .conversations button.active {
        background: #e7f6ee;
      }
      .conversations time {
        margin-left: auto;
        font-size: 0.7rem;
        color: #8ba396;
      }
      .hint {
        padding: 0.75rem 0.5rem;
        color: #7d9488;
        font-size: 0.8rem;
        list-style: none;
      }
      .thread {
        display: flex;
        flex-direction: column;
        min-height: 0;
        background: #f3f9f5;
      }
      .thread-header {
        display: flex;
        align-items: center;
        gap: 0.6rem;
        padding: 0.85rem 1.2rem;
        background: #fff;
        border-bottom: 1px solid #e0ece6;
      }
      .state {
        margin-left: auto;
        font-size: 0.72rem;
        text-transform: uppercase;
        letter-spacing: 0.06em;
        color: #9bb0a5;
      }
      .state.online {
        color: #128c7e;
      }
      .messages {
        flex: 1;
        min-height: 0;
        overflow-y: auto;
        padding: 1.2rem;
        display: flex;
        flex-direction: column;
        gap: 0.5rem;
      }
      .bubble {
        max-width: min(70%, 520px);
        align-self: flex-start;
        padding: 0.55rem 0.75rem 0.4rem;
        border-radius: 12px 12px 12px 4px;
        background: #fff;
        box-shadow: 0 1px 2px rgba(16, 48, 38, 0.08);
      }
      .bubble.mine {
        align-self: flex-end;
        border-radius: 12px 12px 4px 12px;
        background: #d9fdd3;
      }
      .bubble p {
        margin: 0;
        font-size: 0.92rem;
        white-space: pre-wrap;
        overflow-wrap: anywhere;
      }
      .bubble time {
        display: block;
        margin-top: 0.2rem;
        font-size: 0.65rem;
        color: #7d9488;
        text-align: right;
      }
      .composer {
        display: flex;
        gap: 0.6rem;
        padding: 0.8rem 1.2rem;
        background: #fff;
        border-top: 1px solid #e0ece6;
      }
      .composer input {
        flex: 1;
        padding: 0.7rem 0.85rem;
        border: 1px solid #d3e3da;
        border-radius: 999px;
        font-size: 0.92rem;
      }
      .composer button {
        padding: 0.7rem 1.2rem;
        border: 0;
        border-radius: 999px;
        background: #128c7e;
        color: #fff;
        cursor: pointer;
      }
      .composer button:disabled {
        opacity: 0.5;
        cursor: not-allowed;
      }
      .placeholder {
        margin: auto;
        text-align: center;
        color: #5f7a6d;
      }
      .placeholder h1 {
        font-size: 1.4rem;
        margin: 0 0 0.4rem;
      }
      .error {
        margin: 0;
        padding: 0.6rem 1.2rem;
        background: #fdecea;
        color: #b3261e;
        font-size: 0.8rem;
      }
      @media (max-width: 720px) {
        .layout {
          grid-template-columns: 1fr;
        }
        .sidebar {
          display: none;
        }
      }
    `,
  ],
})
export class ChatPage implements OnInit {
  readonly auth = inject(AuthService);
  private readonly chat = inject(ChatService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly scroller = viewChild<ElementRef<HTMLDivElement>>('scroller');

  readonly conversations = this.chat.conversations;
  readonly messages = this.chat.activeMessages;
  readonly activeId = this.chat.activeConversationId;
  readonly activeConversation = this.chat.activeConversation;
  readonly connection = this.chat.connectionState;
  readonly error = this.chat.lastError;
  readonly showSearch = signal(false);
  readonly searchResults = signal<User[]>([]);

  draft = '';
  searchTerm = '';

  constructor() {
    effect(() => {
      const messages = this.messages();
      const element = this.scroller()?.nativeElement;
      if (element && messages.length > 0) {
        queueMicrotask(() => {
          element.scrollTop = element.scrollHeight;
        });
      }
    });
  }

  ngOnInit(): void {
    this.chat.connect();
    this.chat.loadConversations().subscribe({
      error: () => this.error.set('Could not load your conversations'),
    });
    if (!this.auth.user()) {
      this.auth.loadCurrentUser().subscribe({ error: () => this.auth.logout() });
    }
    this.destroyRef.onDestroy(() => this.chat.disconnect());
  }

  name(conversation: Conversation): string {
    return conversation.otherParticipant?.displayName ?? 'Unknown';
  }

  initials(value: string): string {
    return value
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((part) => part[0]?.toUpperCase() ?? '')
      .join('');
  }

  toggleSearch(): void {
    this.showSearch.update((open) => !open);
    if (this.showSearch()) this.search();
  }

  search(): void {
    this.chat.searchUsers(this.searchTerm.trim()).subscribe({
      next: (users: User[]) => this.searchResults.set(users),
      error: () => this.searchResults.set([]),
    });
  }

  startWith(person: User): void {
    this.chat.startConversation(person.id).subscribe({
      next: (conversation: Conversation) => {
        this.chat.openConversation(conversation.id);
        this.showSearch.set(false);
      },
      error: () => this.error.set('Could not start that conversation'),
    });
  }

  open(conversation: Conversation): void {
    this.chat.openConversation(conversation.id);
  }

  send(): void {
    const body = this.draft.trim();
    const conversationId = this.activeId();
    if (!body || !conversationId) return;

    this.draft = '';
    this.chat.sendMessage(conversationId, body).subscribe({
      error: (failure: Error) => {
        this.error.set(failure.message || 'Could not send the message');
        this.draft = body;
      },
    });
  }

  protected trackMessage(_index: number, message: ChatMessage): string {
    return message.id;
  }
}
