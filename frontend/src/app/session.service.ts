import { Injectable, signal } from '@angular/core';
import { LoginResponse } from './api.service';

export type UserRole = 'ALUNO' | 'PROFESSOR';

export interface SessionUser {
  token: string;
  uid: string;
  email: string;
  name: string;
  role: UserRole;
}

const SESSION_KEY = 'teah.session';

@Injectable({ providedIn: 'root' })
export class SessionService {
  readonly user = signal<SessionUser | null>(this.restore());

  signIn(response: LoginResponse): SessionUser {
    const claims = this.readClaims(response.idToken);
    if (claims.papel !== 'ALUNO' && claims.papel !== 'PROFESSOR') {
      throw new Error(
        'O perfil desta conta não está configurado. Fale com a administração da escola.',
      );
    }

    const user: SessionUser = {
      token: response.idToken,
      uid: response.localId,
      email: response.email,
      name:
        response.displayName ||
        (typeof claims.name === 'string' ? claims.name : response.email),
      role: claims.papel,
    };
    sessionStorage.setItem(SESSION_KEY, JSON.stringify(user));
    this.user.set(user);
    return user;
  }

  signOut(): void {
    sessionStorage.removeItem(SESSION_KEY);
    this.user.set(null);
  }

  private restore(): SessionUser | null {
    const value = sessionStorage.getItem(SESSION_KEY);
    if (!value) return null;
    try {
      const user: unknown = JSON.parse(value);
      if (
        typeof user === 'object' &&
        user !== null &&
        'token' in user &&
        'uid' in user &&
        'email' in user &&
        'name' in user &&
        'role' in user &&
        typeof user.token === 'string' &&
        typeof user.uid === 'string' &&
        typeof user.email === 'string' &&
        typeof user.name === 'string' &&
        (user.role === 'ALUNO' || user.role === 'PROFESSOR')
      ) {
        return user as SessionUser;
      }
    } catch {
      sessionStorage.removeItem(SESSION_KEY);
    }
    sessionStorage.removeItem(SESSION_KEY);
    return null;
  }

  private readClaims(token: string): {
    papel?: unknown;
    name?: unknown;
  } {
    const payload = token.split('.')[1];
    if (!payload) throw new Error('O servidor retornou um token inválido.');
    try {
      const normalized = payload.replace(/-/g, '+').replace(/_/g, '/');
      return JSON.parse(atob(normalized)) as {
        papel?: unknown;
        name?: unknown;
      };
    } catch {
      throw new Error('Não foi possível ler o perfil da conta autenticada.');
    }
  }
}
