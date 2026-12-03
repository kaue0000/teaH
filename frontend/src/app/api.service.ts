import { HttpClient, HttpHeaders } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';

declare global {
  interface Window {
    __TEAH_API_URL__?: string;
  }
}

export const API_URL = (
  window.__TEAH_API_URL__ ||
  `${window.location.protocol}//${window.location.hostname}:3001`
).replace(/\/$/, '');

export interface LoginResponse {
  idToken: string;
  refreshToken: string;
  expiresIn: string;
  localId: string;
  email: string;
  displayName?: string;
}

export interface Professor {
  id: string;
  nome: string;
}

export interface ChamadoPendente {
  mensagemId: string;
  sugestaoId: string;
  texto: string;
  rascunho: string;
  criadoEm: string;
  alunoNome: string | null;
  fontes: { trechoDocumentoId: string; documento: string; trecho: string }[];
}

export interface ChamadoAluno {
  mensagemId: string;
  professorNome: string | null;
  texto: string;
  status: 'AGUARDANDO_REVISAO' | 'RESPONDIDO';
  criadoEm: string;
  resposta: string | null;
  decisao: string | null;
  respondidoEm: string | null;
}

export interface SugestaoResponse {
  mensagemId: string;
  sugestaoId: string;
  rascunho: string;
  modelo: string;
  fontes: ChamadoPendente['fontes'];
}

export interface Material {
  id: string;
  nome: string;
  escopo: 'privado' | 'compartilhado';
  tipoMime: string | null;
  criadoEm: string;
  quantidadeTrechos: number;
}

@Injectable({ providedIn: 'root' })
export class ApiService {
  private readonly http = inject(HttpClient);
  private readonly url = API_URL;

  login(email: string, password: string): Observable<LoginResponse> {
    return this.http.post<LoginResponse>(`${this.url}/auth/login`, {
      email,
      password,
    });
  }

  register(
    displayName: string,
    email: string,
    password: string,
  ): Observable<unknown> {
    return this.http.post(`${this.url}/auth/register`, {
      displayName,
      email,
      password,
    });
  }

  logout(token: string): Observable<{ message: string }> {
    return this.http.post<{ message: string }>(
      `${this.url}/auth/logout`,
      {},
      { headers: new HttpHeaders({ Authorization: `Bearer ${token}` }) },
    );
  }

  listProfessors(): Observable<Professor[]> {
    return this.http.get<Professor[]>(`${this.url}/professores`);
  }

  sendTicket(
    professorId: string,
    texto: string,
    arquivo?: File,
  ): Observable<{ mensagemId: string; sugestaoId: string; status: string }> {
    const body = new FormData();
    body.append('professorId', professorId);
    if (texto.trim()) body.append('texto', texto.trim());
    if (arquivo) body.append('arquivo', arquivo);
    return this.http.post<{
      mensagemId: string;
      sugestaoId: string;
      status: string;
    }>(`${this.url}/chamados/enviar`, body);
  }

  listStudentTickets(): Observable<ChamadoAluno[]> {
    return this.http.get<ChamadoAluno[]>(`${this.url}/chamados/meus`);
  }

  listPendingTickets(): Observable<ChamadoPendente[]> {
    return this.http.get<ChamadoPendente[]>(`${this.url}/chamados/pendentes`);
  }

  reviewTicket(payload: {
    mensagemId: string;
    sugestaoId?: string;
    decisao: 'aceita' | 'editada' | 'rejeitada';
    textoFinal?: string;
    justificativa?: string;
  }): Observable<unknown> {
    return this.http.post(`${this.url}/chamados/revisar-sugestao`, payload);
  }

  suggestAnswer(
    mensagemId: string,
    texto: string,
  ): Observable<SugestaoResponse> {
    const body = new FormData();
    body.append('mensagemId', mensagemId);
    body.append('texto', texto);
    return this.http.post<SugestaoResponse>(
      `${this.url}/chamados/sugerir-resposta`,
      body,
    );
  }

  listMaterials(): Observable<Material[]> {
    return this.http.get<Material[]>(`${this.url}/materiais`);
  }

  addMaterial(arquivo: File): Observable<Material> {
    const body = new FormData();
    body.append('arquivo', arquivo);
    return this.http.post<Material>(`${this.url}/materiais`, body);
  }

  deleteMaterial(id: string): Observable<void> {
    return this.http.delete<void>(`${this.url}/materiais/${encodeURIComponent(id)}`);
  }
}

export function getApiErrorMessage(error: unknown): string {
  if (typeof error === 'object' && error !== null && 'error' in error) {
    const response = error.error;
    if (
      typeof response === 'object' &&
      response !== null &&
      'message' in response
    ) {
      const message = response.message;
      if (typeof message === 'string') return message;
      if (Array.isArray(message)) return message.join(' ');
    }
  }
  if (error instanceof Error && error.message) return error.message;
  return 'Não foi possível concluir a solicitação. Tente novamente.';
}
