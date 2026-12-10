import { provideHttpClient } from '@angular/common/http';
import {
  HttpTestingController,
  provideHttpClientTesting,
} from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { API_URL, ChamadoPendente } from './api.service';
import { App } from './app';

describe('App', () => {
  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [App],
      providers: [provideHttpClient(), provideHttpClientTesting()],
    })
      .compileComponents();
  });

  afterEach(() => {
    TestBed.inject(HttpTestingController).verify();
  });

  it('should create the app', () => {
    const fixture = TestBed.createComponent(App);
    const app = fixture.componentInstance;
    expect(app).toBeTruthy();
  });

  it('should render the sign-in experience', async () => {
    const fixture = TestBed.createComponent(App);
    await fixture.whenStable();
    fixture.detectChanges();

    const compiled = fixture.nativeElement as HTMLElement;
    expect(compiled.querySelector('h2')?.textContent).toContain('Entre na sua conta');
  });

  it('should finish loading and show the API error when login fails', async () => {
    const fixture = TestBed.createComponent(App);
    const app = fixture.componentInstance;
    app.email = 'nao-cadastrado@example.com';
    app.password = 'senha-invalida';

    const login = app.authenticate();
    const request = TestBed.inject(HttpTestingController).expectOne(
      `${API_URL}/auth/login`,
    );
    request.flush(
      { message: 'E-mail ou senha inválidos.' },
      { status: 401, statusText: 'Unauthorized' },
    );
    await login;

    expect(app.busy()).toBe(false);
    expect(app.error()).toBe('E-mail ou senha inválidos.');
    fixture.detectChanges();
    expect(
      fixture.nativeElement.querySelector('[role="alert"]')?.textContent,
    ).toContain('E-mail ou senha inválidos.');
  });

  it('should edit locally and restore the suggestion when editing is canceled', () => {
    const app = TestBed.createComponent(App).componentInstance;
    const ticket: ChamadoPendente = {
      mensagemId: 'message-1',
      sugestaoId: 'suggestion-1',
      texto: 'Preciso de ajuda com a atividade.',
      rascunho: 'Confira o material da aula.',
      criadoEm: '2026-12-08T12:00:00.000Z',
      alunoNome: 'Aluno',
      fontes: [],
    };

    app.startEditing(ticket);

    expect(app.editingTicketIds().has(ticket.mensagemId)).toBe(true);
    ticket.rascunho = 'Texto alterado.';
    app.cancelEditing(ticket);

    expect(ticket.rascunho).toBe('Confira o material da aula.');
    expect(app.editingTicketIds().has(ticket.mensagemId)).toBe(false);
    TestBed.inject(HttpTestingController).expectNone(
      `${API_URL}/chamados/revisar-sugestao`,
    );
  });
});
