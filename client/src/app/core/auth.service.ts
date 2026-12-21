import { HttpClient } from '@angular/common/http';
import { Injectable, computed, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import { Observable, map, tap } from 'rxjs';
import { environment } from '../../environments/environment';
import { AuthResponse, User } from './models';

const TOKEN_KEY = 'chat.token';

@Injectable({ providedIn: 'root' })
export class AuthService {
  private readonly http = inject(HttpClient);
  private readonly router = inject(Router);

  readonly token = signal<string | null>(localStorage.getItem(TOKEN_KEY));
  readonly user = signal<User | null>(null);
  readonly isLoggedIn = computed(() => this.token() !== null);

  signup(input: {
    username: string;
    displayName: string;
    email: string;
    password: string;
  }): Observable<User> {
    return this.http.post<AuthResponse>(`${environment.apiUrl}/api/auth/signup`, input).pipe(
      tap((response: AuthResponse) => this.remember(response)),
      map((response: AuthResponse) => response.user),
    );
  }

  login(identifier: string, password: string): Observable<User> {
    return this.http
      .post<AuthResponse>(`${environment.apiUrl}/api/auth/login`, { identifier, password })
      .pipe(
        tap((response: AuthResponse) => this.remember(response)),
        map((response: AuthResponse) => response.user),
      );
  }

  loadCurrentUser(): Observable<User> {
    return this.http
      .get<{ user: User }>(`${environment.apiUrl}/api/auth/me`)
      .pipe(
        map((response: { user: User }) => {
          this.user.set(response.user);
          return response.user;
        }),
      );
  }

  logout(): void {
    localStorage.removeItem(TOKEN_KEY);
    this.token.set(null);
    this.user.set(null);
    void this.router.navigateByUrl('/login');
  }

  private remember(response: AuthResponse): void {
    localStorage.setItem(TOKEN_KEY, response.token);
    this.token.set(response.token);
    this.user.set(response.user);
  }
}
