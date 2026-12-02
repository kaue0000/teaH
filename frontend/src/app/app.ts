import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { Component, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { finalize } from 'rxjs';

type Feedback = { type: 'success' | 'error'; text: string };

@Component({
  imports: [ReactiveFormsModule],
  selector: 'app-root',
  styleUrl: './app.css',
  templateUrl: './app.html',
})
export class App {
  private readonly http = inject(HttpClient);
  private readonly formBuilder = inject(FormBuilder);
  private readonly authUrl = 'http://localhost:3001/auth';

  protected readonly isRegistering = signal(false);
  protected readonly showPassword = signal(false);
  protected readonly loading = signal(false);
  protected readonly feedback = signal<Feedback | null>(null);

  protected readonly loginForm = this.formBuilder.nonNullable.group({
    email: ['', [Validators.required, Validators.email]],
    password: ['', [Validators.required]],
  });

  protected readonly registerForm = this.formBuilder.nonNullable.group({
    displayName: ['', [Validators.required, Validators.maxLength(100)]],
    email: ['', [Validators.required, Validators.email]],
    password: ['', [Validators.required, Validators.minLength(6), Validators.maxLength(128)]],
  });

  protected showRegister(): void {
    this.isRegistering.set(true);
    this.showPassword.set(false);
    this.feedback.set(null);
  }

  protected showLogin(): void {
    this.isRegistering.set(false);
    this.showPassword.set(false);
    this.feedback.set(null);
  }

  protected togglePassword(): void {
    this.showPassword.update((visible) => !visible);
  }

  protected login(): void {
    if (this.loginForm.invalid) {
      this.loginForm.markAllAsTouched();
      return;
    }

    this.feedback.set(null);
    this.loading.set(true);
    this.http
      .post(`${this.authUrl}/login`, this.loginForm.getRawValue())
      .pipe(finalize(() => this.loading.set(false)))
      .subscribe({
        next: () =>
          this.feedback.set({
            type: 'success',
            text: 'Login realizado com sucesso. Que bom ter você de volta!',
          }),
        error: (error: unknown) => this.feedback.set(this.getErrorFeedback(error)),
      });
  }

  protected register(): void {
    if (this.registerForm.invalid) {
      this.registerForm.markAllAsTouched();
      return;
    }

    this.feedback.set(null);
    this.loading.set(true);
    this.http
      .post(`${this.authUrl}/register`, this.registerForm.getRawValue())
      .pipe(finalize(() => this.loading.set(false)))
      .subscribe({
        next: () => {
          this.showLogin();
          this.feedback.set({
            type: 'success',
            text: 'Conta criada com sucesso. Entre com seu e-mail e senha.',
          });
        },
        error: (error: unknown) => this.feedback.set(this.getErrorFeedback(error)),
      });
  }

  private getErrorFeedback(error: unknown): Feedback {
    if (error instanceof HttpErrorResponse) {
      const message = error.error?.message;
      if (typeof message === 'string') {
        return { type: 'error', text: message };
      }
      if (Array.isArray(message) && message.every((item) => typeof item === 'string')) {
        return { type: 'error', text: message.join(' ') };
      }
      if (error.status === 0) {
        return {
          type: 'error',
          text: 'Não foi possível conectar ao servidor. Verifique se o backend está em execução e tente novamente.',
        };
      }
    }

    return {
      type: 'error',
      text: 'Não foi possível concluir a solicitação. Tente novamente.',
    };
  }
}
