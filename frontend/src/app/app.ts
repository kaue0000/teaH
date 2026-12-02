import { HttpClient, HttpErrorResponse, HttpHeaders } from '@angular/common/http';
import { Component, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { finalize } from 'rxjs';

type UserRole = 'ALUNO' | 'PROFESSOR';
type Feedback = { type: 'success' | 'error'; text: string };

interface LoginResponse {
  idToken: string;
}

interface Professor {
  id: string;
  nome: string;
}

interface StudentCall {
  mensagemId: string;
  professorNome: string | null;
  texto: string;
  status: 'AGUARDANDO_REVISAO' | 'RESPONDIDO';
  criadoEm: string;
  resposta: string | null;
  decisao: 'aceita' | 'editada' | 'rejeitada' | 'manual' | null;
  respondidoEm: string | null;
  alunoEmail?: string;
}

interface PendingCall {
  mensagemId: string;
  sugestaoId: string;
  texto: string;
  rascunho: string;
  criadoEm: string;
  respostaIaEm: string;
  alunoNome: string | null;
  fontes: { trechoDocumentoId: string; documento: string; trecho: string }[];
  alunoEmail?: string;
}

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
  private readonly apiUrl = 'http://localhost:3001';

  protected readonly prototypeMode = true;
  protected readonly isRegistering = signal(false);
  protected readonly showPassword = signal(false);
  protected readonly loading = signal(false);
  protected readonly feedback = signal<Feedback | null>(null);
  protected readonly userRole = signal<UserRole | null>(null);
  protected readonly prototypeRole = signal<UserRole>('ALUNO');
  protected readonly authToken = signal<string | null>(null);
  protected readonly currentEmail = signal('');
  protected readonly professors = signal<Professor[]>([]);
  protected readonly studentCalls = signal<StudentCall[]>([]);
  protected readonly pendingCalls = signal<PendingCall[]>([]);
  protected readonly expandedCallId = signal<string | null>(null);
  protected readonly editingCallId = signal<string | null>(null);
  protected readonly rejectingCallId = signal<string | null>(null);
  protected readonly busyCallId = signal<string | null>(null);
  protected readonly editedReply = signal('');
  protected readonly rejectionReason = signal('');

  protected readonly loginForm = this.formBuilder.nonNullable.group({
    email: ['', [Validators.required, Validators.email]],
    password: ['', [Validators.required]],
  });

  protected readonly registerForm = this.formBuilder.nonNullable.group({
    displayName: ['', [Validators.required, Validators.maxLength(100)]],
    email: ['', [Validators.required, Validators.email]],
    password: ['', [Validators.required, Validators.minLength(6), Validators.maxLength(128)]],
  });

  protected readonly callForm = this.formBuilder.nonNullable.group({
    professorId: ['', [Validators.required]],
    texto: ['', [Validators.required, Validators.minLength(10), Validators.maxLength(2000)]],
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

    if (this.prototypeMode) {
      this.currentEmail.set(this.loginForm.controls.email.value);
      this.userRole.set(this.prototypeRole());
      this.authToken.set('prototype-session');
      this.feedback.set(null);
      this.loadWorkspace();
      return;
    }

    this.feedback.set(null);
    this.loading.set(true);
    this.http
      .post<LoginResponse>(`${this.authUrl}/login`, this.loginForm.getRawValue())
      .pipe(finalize(() => this.loading.set(false)))
      .subscribe({
        next: (response) => {
          const role = this.readUserRole(response.idToken);
          if (!role) {
            this.feedback.set({
              type: 'error',
              text: 'Não foi possível identificar o perfil desta conta.',
            });
            return;
          }

          this.authToken.set(response.idToken);
          this.userRole.set(role);
          this.feedback.set(null);
          this.loadWorkspace();
        },
        error: (error: unknown) => this.feedback.set(this.getErrorFeedback(error)),
      });
  }

  protected register(): void {
    if (this.registerForm.invalid) {
      this.registerForm.markAllAsTouched();
      return;
    }

    if (this.prototypeMode) {
      const { displayName, email } = this.registerForm.getRawValue();
      this.currentEmail.set(email);
      this.loginForm.controls.email.setValue(email);
      this.prototypeRole.set('ALUNO');
      this.userRole.set('ALUNO');
      this.authToken.set('prototype-session');
      this.feedback.set({
        type: 'success',
        text: `Protótipo: conta de ${displayName} criada nesta sessão. Nenhum dado foi enviado a um servidor.`,
      });
      this.loadWorkspace();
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

  protected logout(): void {
    this.authToken.set(null);
    this.userRole.set(null);
    if (!this.prototypeMode) {
      this.professors.set([]);
      this.studentCalls.set([]);
      this.pendingCalls.set([]);
    }
    this.feedback.set(null);
    this.loginForm.reset();
    this.callForm.reset();
  }

  protected setPrototypeRole(role: UserRole): void {
    this.prototypeRole.set(role);
  }

  protected sendCall(): void {
    if (this.callForm.invalid) {
      this.callForm.markAllAsTouched();
      return;
    }

    if (this.prototypeMode) {
      const values = this.callForm.getRawValue();
      const professor = this.professors().find((item) => item.id === values.professorId);
      if (!professor) {
        this.feedback.set({
          type: 'error',
          text: 'Selecione um professor da lista para continuar.',
        });
        return;
      }

      const now = new Date().toISOString();
      const mensagemId = `demo-${Date.now()}`;
      const demoReply =
        'Sugestão de demonstração: obrigado por compartilhar sua dúvida. Um professor poderá revisar e adaptar esta resposta.';
      this.studentCalls.update((calls) => [
        {
          mensagemId,
          professorNome: professor.nome,
          texto: values.texto,
          status: 'AGUARDANDO_REVISAO',
          criadoEm: now,
          resposta: null,
          decisao: null,
          respondidoEm: null,
          alunoEmail: this.currentEmail(),
        },
        ...calls,
      ]);
      this.pendingCalls.update((calls) => [
        {
          mensagemId,
          sugestaoId: `${mensagemId}-suggestion`,
          texto: values.texto,
          rascunho: demoReply,
          criadoEm: now,
          respostaIaEm: now,
          alunoNome: this.currentEmail().split('@')[0] || 'Aluno de demonstração',
          fontes: [],
          alunoEmail: this.currentEmail(),
        },
        ...calls,
      ]);
      this.callForm.reset();
      this.feedback.set({
        type: 'success',
        text: 'Chamado de demonstração enviado. Nenhuma IA foi acionada.',
      });
      return;
    }

    const options = this.requestOptions();
    if (!options) return;

    this.feedback.set(null);
    this.loading.set(true);
    this.http
      .post(`${this.apiUrl}/chamados/enviar`, this.callForm.getRawValue(), options)
      .pipe(finalize(() => this.loading.set(false)))
      .subscribe({
        next: () => {
          this.callForm.reset();
          this.feedback.set({
            type: 'success',
            text: 'Chamado enviado. A sugestão ficará disponível para revisão do professor.',
          });
          this.loadStudentCalls();
        },
        error: (error: unknown) => this.feedback.set(this.getErrorFeedback(error)),
      });
  }

  protected toggleDetails(callId: string): void {
    this.expandedCallId.update((current) => (current === callId ? null : callId));
  }

  protected updateEditedReply(event: Event): void {
    if (event.target instanceof HTMLTextAreaElement) {
      this.editedReply.set(event.target.value);
    }
  }

  protected updateRejectionReason(event: Event): void {
    if (event.target instanceof HTMLTextAreaElement) {
      this.rejectionReason.set(event.target.value);
    }
  }

  protected regenerateSuggestion(call: PendingCall): void {
    if (this.prototypeMode) {
      const now = new Date().toISOString();
      this.pendingCalls.update((calls) =>
        calls.map((item) =>
          item.mensagemId === call.mensagemId
            ? {
                ...item,
                respostaIaEm: now,
                rascunho:
                  'Nova sugestão demonstrativa: agradeça o contato e informe que o professor dará continuidade ao atendimento.',
              }
            : item,
        ),
      );
      this.feedback.set({
        type: 'success',
        text: 'Sugestão demonstrativa atualizada. Nenhuma IA foi acionada.',
      });
      return;
    }

    const options = this.requestOptions();
    if (!options) return;

    this.busyCallId.set(call.mensagemId);
    this.feedback.set(null);
    this.http
      .post(`${this.apiUrl}/chamados/sugerir-resposta`, { mensagemId: call.mensagemId }, options)
      .pipe(finalize(() => this.busyCallId.set(null)))
      .subscribe({
        next: () => {
          this.feedback.set({
            type: 'success',
            text: 'Uma nova sugestão foi solicitada.',
          });
          this.loadPendingCalls();
        },
        error: (error: unknown) => this.feedback.set(this.getErrorFeedback(error)),
      });
  }

  protected acceptSuggestion(call: PendingCall): void {
    this.reviewCall(call, {
      decisao: 'aceita',
      mensagemId: call.mensagemId,
      sugestaoId: call.sugestaoId,
    });
  }

  protected startEditing(call: PendingCall): void {
    this.editingCallId.set(call.mensagemId);
    this.editedReply.set(call.rascunho);
    this.rejectingCallId.set(null);
  }

  protected saveEditedSuggestion(call: PendingCall): void {
    const textoFinal = this.editedReply().trim();
    if (!textoFinal) {
      this.feedback.set({
        type: 'error',
        text: 'Escreva a resposta modificada antes de salvar.',
      });
      return;
    }

    this.reviewCall(call, {
      decisao: 'editada',
      mensagemId: call.mensagemId,
      sugestaoId: call.sugestaoId,
      textoFinal,
    });
  }

  protected startRejecting(call: PendingCall): void {
    this.rejectingCallId.set(call.mensagemId);
    this.rejectionReason.set('');
    this.editingCallId.set(null);
  }

  protected rejectSuggestion(call: PendingCall): void {
    const justificativa = this.rejectionReason().trim();
    if (!justificativa) {
      this.feedback.set({
        type: 'error',
        text: 'Informe o motivo para rejeitar esta sugestão.',
      });
      return;
    }

    this.reviewCall(call, {
      decisao: 'rejeitada',
      mensagemId: call.mensagemId,
      sugestaoId: call.sugestaoId,
      justificativa,
    });
  }

  protected formatDate(value: string | null): string {
    if (!value) return 'Aguardando resposta';
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return 'Data indisponível';
    return new Intl.DateTimeFormat('pt-BR', {
      dateStyle: 'medium',
      timeStyle: 'short',
    }).format(date);
  }

  private loadWorkspace(): void {
    if (this.prototypeMode) {
      if (this.userRole() === 'PROFESSOR') {
        this.professors.set([]);
        if (!this.pendingCalls().length) {
          const now = new Date().toISOString();
          this.pendingCalls.set([
            {
              mensagemId: 'demo-chamado-1',
              sugestaoId: 'demo-sugestao-1',
              texto:
                'Olá, professora! Estou com dúvidas sobre como organizar meu trabalho de ciências e quais fontes posso usar.',
              rascunho:
                'Olá! Fico feliz que tenha pedido ajuda. Comece escolhendo um tema que desperte sua curiosidade e organize as informações em tópicos. Você pode usar os materiais indicados em aula e anotar as fontes consultadas. Se quiser, podemos conversar sobre seu tema na próxima aula.',
              criadoEm: now,
              respostaIaEm: now,
              alunoNome: 'Estudante de demonstração',
              fontes: [],
              alunoEmail: 'demo@teah.local',
            },
          ]);
        }
      } else {
        this.professors.set([
          { id: 'professora-maria', nome: 'Maria Oliveira' },
          { id: 'professor-joao', nome: 'João Santos' },
          { id: 'professora-ana', nome: 'Ana Costa' },
        ]);
      }
      return;
    }

    if (this.userRole() === 'PROFESSOR') {
      this.loadPendingCalls();
      return;
    }

    this.loadProfessors();
    this.loadStudentCalls();
  }

  private loadProfessors(): void {
    this.http.get<Professor[]>(`${this.apiUrl}/professores`).subscribe({
      next: (professors) => this.professors.set(professors),
      error: (error: unknown) => this.feedback.set(this.getErrorFeedback(error)),
    });
  }

  private loadStudentCalls(): void {
    const options = this.requestOptions();
    if (!options) return;

    this.http.get<StudentCall[]>(`${this.apiUrl}/chamados/meus`, options).subscribe({
      next: (calls) => this.studentCalls.set(calls),
      error: (error: unknown) => this.feedback.set(this.getErrorFeedback(error)),
    });
  }

  private loadPendingCalls(): void {
    const options = this.requestOptions();
    if (!options) return;

    this.http.get<PendingCall[]>(`${this.apiUrl}/chamados/pendentes`, options).subscribe({
      next: (calls) => this.pendingCalls.set(calls),
      error: (error: unknown) => this.feedback.set(this.getErrorFeedback(error)),
    });
  }

  private reviewCall(
    call: PendingCall,
    decision: {
      decisao: 'aceita' | 'editada' | 'rejeitada';
      mensagemId: string;
      sugestaoId: string;
      textoFinal?: string;
      justificativa?: string;
    },
  ): void {
    if (this.prototypeMode) {
      if (decision.decisao !== 'rejeitada') {
        const now = new Date().toISOString();
        const studentReply = decision.decisao === 'editada' ? decision.textoFinal : call.rascunho;
        this.studentCalls.update((calls) =>
          calls.map((item) =>
            item.mensagemId === call.mensagemId
              ? {
                  ...item,
                  status: 'RESPONDIDO',
                  resposta: studentReply ?? null,
                  decisao: decision.decisao,
                  respondidoEm: now,
                }
              : item,
          ),
        );
        this.pendingCalls.update((calls) =>
          calls.filter((item) => item.mensagemId !== call.mensagemId),
        );
      }
      this.editingCallId.set(null);
      this.rejectingCallId.set(null);
      this.feedback.set({
        type: 'success',
        text:
          decision.decisao === 'rejeitada'
            ? 'Sugestão de demonstração rejeitada; o chamado continua pendente.'
            : 'Revisão de demonstração registrada. Nenhum serviço externo foi chamado.',
      });
      return;
    }

    const options = this.requestOptions();
    if (!options) return;

    this.busyCallId.set(call.mensagemId);
    this.feedback.set(null);
    this.http
      .post(`${this.apiUrl}/chamados/revisar-sugestao`, decision, options)
      .pipe(finalize(() => this.busyCallId.set(null)))
      .subscribe({
        next: () => {
          this.editingCallId.set(null);
          this.rejectingCallId.set(null);
          this.feedback.set({
            type: 'success',
            text:
              decision.decisao === 'rejeitada'
                ? 'Sugestão rejeitada. O chamado continua pendente.'
                : 'Revisão registrada com sucesso.',
          });
          this.loadPendingCalls();
        },
        error: (error: unknown) => this.feedback.set(this.getErrorFeedback(error)),
      });
  }

  private requestOptions(): { headers: HttpHeaders } | null {
    const token = this.authToken();
    if (!token) {
      this.logout();
      return null;
    }

    return { headers: new HttpHeaders({ Authorization: `Bearer ${token}` }) };
  }

  private readUserRole(token: string): UserRole | null {
    const payload = token.split('.')[1];
    if (!payload) return null;

    try {
      const base64 = payload.replace(/-/g, '+').replace(/_/g, '/');
      const padded = base64.padEnd(Math.ceil(base64.length / 4) * 4, '=');
      const claims = JSON.parse(atob(padded)) as { papel?: unknown };
      return claims.papel === 'ALUNO' || claims.papel === 'PROFESSOR' ? claims.papel : null;
    } catch {
      return null;
    }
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
