import { HttpErrorResponse } from '@angular/common/http';
import { Component, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { AuthService } from '../../core/auth.service';

@Component({
  selector: 'app-signup',
  imports: [FormsModule, RouterLink],
  template: `
    <main class="auth-card">
      <h1>Create an account</h1>
      <p class="lede">Two accounts are enough to try the real-time chat.</p>
      <form (ngSubmit)="submit()">
        <label>
          Username
          <input name="username" [(ngModel)]="username" autocomplete="username" required />
        </label>
        <label>
          Display name
          <input name="displayName" [(ngModel)]="displayName" autocomplete="name" />
        </label>
        <label>
          Email
          <input name="email" type="email" [(ngModel)]="email" autocomplete="email" required />
        </label>
        <label>
          Password (8+ characters)
          <input
            name="password"
            type="password"
            [(ngModel)]="password"
            autocomplete="new-password"
            required
          />
        </label>
        @if (error) {
          <p class="error">{{ error }}</p>
        }
        <button type="submit" [disabled]="busy || !username || !email || password.length < 8">
          {{ busy ? 'Creating…' : 'Create account' }}
        </button>
      </form>
      <p class="switch">Already have an account? <a routerLink="/login">Sign in</a></p>
    </main>
  `,
  styles: [
    `
      .auth-card {
        max-width: 380px;
        margin: 6vh auto;
        padding: 2rem;
        border-radius: 18px;
        background: #fff;
        box-shadow: 0 18px 50px rgba(15, 40, 30, 0.12);
      }
      h1 {
        margin: 0 0 0.25rem;
        font-size: 1.5rem;
      }
      .lede {
        margin: 0 0 1.5rem;
        color: #5a6b63;
        font-size: 0.9rem;
      }
      form {
        display: grid;
        gap: 0.85rem;
      }
      label {
        display: grid;
        gap: 0.35rem;
        font-size: 0.85rem;
        color: #37514a;
      }
      input {
        padding: 0.7rem 0.8rem;
        border: 1px solid #cfded6;
        border-radius: 10px;
        font-size: 0.95rem;
      }
      input:focus {
        outline: 2px solid #25d366;
        outline-offset: 1px;
      }
      button {
        padding: 0.8rem;
        border: 0;
        border-radius: 10px;
        background: #128c7e;
        color: #fff;
        font-size: 0.95rem;
        cursor: pointer;
      }
      button:disabled {
        opacity: 0.6;
        cursor: not-allowed;
      }
      .error {
        margin: 0;
        color: #b3261e;
        font-size: 0.85rem;
      }
      .switch {
        margin: 1.25rem 0 0;
        font-size: 0.85rem;
        color: #5a6b63;
      }
      .switch a {
        color: #128c7e;
      }
    `,
  ],
})
export class SignupPage {
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);

  username = '';
  displayName = '';
  email = '';
  password = '';
  error = '';
  busy = false;

  submit(): void {
    if (this.busy) return;
    this.busy = true;
    this.error = '';
    this.auth
      .signup({
        username: this.username.trim().toLowerCase(),
        displayName: this.displayName.trim() || this.username.trim(),
        email: this.email.trim().toLowerCase(),
        password: this.password,
      })
      .subscribe({
        next: () => {
          this.busy = false;
          void this.router.navigateByUrl('/chat');
        },
        error: (response: HttpErrorResponse) => {
          this.busy = false;
          this.error = response.error?.error ?? 'Could not create the account';
        },
      });
  }
}
