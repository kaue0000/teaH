import { CommonModule } from '@angular/common';
import { Component, OnInit, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { firstValueFrom } from 'rxjs';
import {
  ApiService,
  ChamadoAluno,
  ChamadoPendente,
  Material,
  Professor,
  SugestaoResponse,
  getApiErrorMessage,
} from './api.service';
import { SessionService, SessionUser } from './session.service';

type TeacherSection = 'chamados' | 'materiais';

@Component({
  imports: [CommonModule, FormsModule],
  selector: 'app-root',
  styleUrl: './app.css',
  templateUrl: './app.html',
})
export class App implements OnInit {
  private readonly api = inject(ApiService);
  readonly session = inject(SessionService);

  registerMode = false;
  name = '';
  email = '';
  password = '';
  showPassword = false;
  readonly message = signal('');
  readonly error = signal('');
  readonly busy = signal(false);
  readonly editingTicketIds = signal<ReadonlySet<string>>(new Set());
  private readonly originalDrafts = new Map<string, string>();
  activeSection: TeacherSection = 'chamados';

  teachers: Professor[] = [];
  selectedTeacherId = '';
  ticketText = '';
  ticketFile: File | null = null;
  studentTickets: ChamadoAluno[] = [];

  pendingTickets: ChamadoPendente[] = [];
  materials: Material[] = [];
  materialFile: File | null = null;

  ngOnInit(): void {
    const user = this.session.user();
    if (user) void this.loadDashboard(user);
  }

  async authenticate(): Promise<void> {
    const registering = this.registerMode;
    this.error.set('');
    this.message.set('');
    this.email = this.email.trim();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(this.email)) {
      this.error.set('Digite um e-mail válido.');
      return;
    }
    if (!this.password || (registering && this.password.length < 6)) {
      this.error.set(registering
        ? 'A senha precisa ter pelo menos 6 caracteres.'
        : 'Informe sua senha.');
      return;
    }
    if (registering && !this.name.trim()) {
      this.error.set('Informe seu nome para continuar.');
      return;
    }
    this.busy.set(true);
    try {
      if (registering) {
        await firstValueFrom(
          this.api.register(this.name, this.email, this.password),
        );
      }
      const response = await firstValueFrom(
        this.api.login(this.email, this.password),
      );
      const user = this.session.signIn(response);
      this.registerMode = false;
      this.resetAuthForm();
      this.message.set(registering
        ? 'Conta criada. Você já está conectado.'
        : '');
      await this.loadDashboard(user);
    } catch (error) {
      this.error.set(getApiErrorMessage(error));
    } finally {
      this.busy.set(false);
    }
  }

  toggleRegister(): void {
    this.registerMode = !this.registerMode;
    this.error.set('');
    this.message.set('');
  }

  async logout(): Promise<void> {
    const user = this.session.user();
    if (!user) return;
    this.busy.set(true);
    this.error.set('');
    try {
      await firstValueFrom(this.api.logout(user.token));
      this.session.signOut();
      this.resetDashboard();
    } catch (error) {
      this.error.set(getApiErrorMessage(error));
    } finally {
      this.busy.set(false);
    }
  }

  async loadDashboard(user: SessionUser): Promise<void> {
    this.error.set('');
    this.busy.set(true);
    try {
      if (user.role === 'ALUNO') {
        const [teachers, tickets] = await Promise.all([
          firstValueFrom(this.api.listProfessors()),
          firstValueFrom(this.api.listStudentTickets()),
        ]);
        this.teachers = teachers;
        this.studentTickets = tickets;
        this.selectedTeacherId = teachers[0]?.id ?? '';
      } else {
        await this.loadTeacherSection();
      }
    } catch (error) {
      this.error.set(getApiErrorMessage(error));
    } finally {
      this.busy.set(false);
    }
  }

  async sendTicket(): Promise<void> {
    if (!this.selectedTeacherId) {
      this.error.set('Selecione um professor antes de enviar o chamado.');
      return;
    }
    if (!this.ticketText.trim() && !this.ticketFile) {
      this.error.set('Escreva sua mensagem ou anexe um arquivo.');
      return;
    }
    this.busy.set(true);
    this.error.set('');
    this.message.set('');
    try {
      await firstValueFrom(
        this.api.sendTicket(
          this.selectedTeacherId,
          this.ticketText,
          this.ticketFile ?? undefined,
        ),
      );
      this.ticketText = '';
      this.ticketFile = null;
      const input = document.getElementById('ticket-file') as HTMLInputElement | null;
      if (input) input.value = '';
      this.message.set('Chamado enviado. O professor responsável recebeu sua mensagem.');
      await this.refreshStudentTickets();
    } catch (error) {
      this.error.set(getApiErrorMessage(error));
    } finally {
      this.busy.set(false);
    }
  }

  async refreshStudentTickets(): Promise<void> {
    this.studentTickets = await firstValueFrom(this.api.listStudentTickets());
  }

  async loadTeacherSection(): Promise<void> {
    this.error.set('');
    this.busy.set(true);
    try {
      if (this.activeSection === 'chamados') {
        this.pendingTickets = await firstValueFrom(
          this.api.listPendingTickets(),
        );
      } else {
        this.materials = await firstValueFrom(this.api.listMaterials());
      }
    } catch (error) {
      this.error.set(getApiErrorMessage(error));
    } finally {
      this.busy.set(false);
    }
  }

  async review(
    ticket: ChamadoPendente,
    decision: 'aceita' | 'editada' | 'rejeitada',
    text?: string,
    justification?: string,
  ): Promise<void> {
    if (decision === 'editada' && !text?.trim()) {
      this.error.set('Escreva a resposta antes de concluir o atendimento.');
      return;
    }
    if (decision === 'rejeitada' && !justification?.trim()) {
      this.error.set('Informe por que a sugestão foi rejeitada.');
      return;
    }

    this.busy.set(true);
    this.error.set('');
    this.message.set('');
    try {
      await firstValueFrom(
        this.api.reviewTicket({
          mensagemId: ticket.mensagemId,
          sugestaoId: ticket.sugestaoId,
          decisao: decision,
          ...(decision === 'editada' ? { textoFinal: text?.trim() } : {}),
          ...(decision === 'rejeitada'
            ? { justificativa: justification?.trim() }
            : {}),
        }),
      );
      this.editingTicketIds.update((ids) => {
        const next = new Set(ids);
        next.delete(ticket.mensagemId);
        return next;
      });
      this.originalDrafts.delete(ticket.mensagemId);
      this.message.set(
        decision === 'rejeitada'
          ? 'Sugestão rejeitada. O chamado continua pendente para uma nova resposta.'
          : 'Atendimento concluído.',
      );
      await this.loadTeacherSection();
    } catch (error) {
      this.error.set(getApiErrorMessage(error));
    } finally {
      this.busy.set(false);
    }
  }

  startEditing(ticket: ChamadoPendente): void {
    this.originalDrafts.set(ticket.mensagemId, ticket.rascunho);
    this.editingTicketIds.update((ids) => new Set(ids).add(ticket.mensagemId));
  }

  cancelEditing(ticket: ChamadoPendente): void {
    const originalDraft = this.originalDrafts.get(ticket.mensagemId);
    if (originalDraft !== undefined) ticket.rascunho = originalDraft;
    this.originalDrafts.delete(ticket.mensagemId);
    this.editingTicketIds.update((ids) => {
      const next = new Set(ids);
      next.delete(ticket.mensagemId);
      return next;
    });
  }

  async regenerateSuggestion(ticket: ChamadoPendente): Promise<void> {
    if (ticket.texto.trim().length < 10) {
      this.error.set(
        'Não há texto suficiente para gerar outra sugestão. Confira os anexos e responda manualmente.',
      );
      return;
    }
    this.busy.set(true);
    this.error.set('');
    try {
      const suggestion: SugestaoResponse = await firstValueFrom(
        this.api.suggestAnswer(ticket.mensagemId, ticket.texto),
      );
      ticket.sugestaoId = suggestion.sugestaoId;
      ticket.rascunho = suggestion.rascunho;
      ticket.fontes = suggestion.fontes ?? [];
      this.message.set('Nova sugestão gerada. Revise antes de concluir.');
    } catch (error) {
      this.error.set(getApiErrorMessage(error));
    } finally {
      this.busy.set(false);
    }
  }

  async uploadMaterial(): Promise<void> {
    if (!this.materialFile) {
      this.error.set('Selecione um arquivo PDF ou TXT para adicionar.');
      return;
    }
    this.busy.set(true);
    this.error.set('');
    this.message.set('');
    try {
      await firstValueFrom(this.api.addMaterial(this.materialFile));
      this.materialFile = null;
      const input = document.getElementById('material-file') as HTMLInputElement | null;
      if (input) input.value = '';
      this.message.set('Material adicionado e indexado para uso nas sugestões.');
      this.materials = await firstValueFrom(this.api.listMaterials());
    } catch (error) {
      this.error.set(getApiErrorMessage(error));
    } finally {
      this.busy.set(false);
    }
  }

  async deleteMaterial(material: Material): Promise<void> {
    if (material.escopo !== 'privado') {
      this.error.set('Somente materiais privados podem ser removidos por você.');
      return;
    }
    this.busy.set(true);
    this.error.set('');
    try {
      await firstValueFrom(this.api.deleteMaterial(material.id));
      this.materials = await firstValueFrom(this.api.listMaterials());
      this.message.set('Material removido.');
    } catch (error) {
      this.error.set(getApiErrorMessage(error));
    } finally {
      this.busy.set(false);
    }
  }

  onTicketFile(event: Event): void {
    this.ticketFile = (event.target as HTMLInputElement).files?.[0] ?? null;
    this.error.set('');
  }

  onMaterialFile(event: Event): void {
    this.materialFile = (event.target as HTMLInputElement).files?.[0] ?? null;
    this.error.set('');
  }

  async switchTeacherSection(section: TeacherSection): Promise<void> {
    this.activeSection = section;
    this.message.set('');
    await this.loadTeacherSection();
  }

  private resetAuthForm(): void {
    this.name = '';
    this.email = '';
    this.password = '';
    this.showPassword = false;
  }

  private resetDashboard(): void {
    this.teachers = [];
    this.studentTickets = [];
    this.pendingTickets = [];
    this.materials = [];
    this.message.set('');
  }
}
