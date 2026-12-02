import { describe, expect, it, jest } from '@jest/globals';
import type { PoolClient } from 'pg';
import type { AuthenticatedProfessor } from '../auth/firebase-professor.guard';
import type { PostgresService } from '../database/postgres.service';
import type { OllamaEmbeddingService } from '../ia/providers/ollama-embedding.service';
import { MateriaisService } from './materiais.service';

describe('MateriaisService', () => {
  const professor: AuthenticatedProfessor = {
    uid: 'professor-uid',
    email: 'professor@example.com',
    nome: 'Professor',
  };

  it('filtra a busca vetorial por materiais compartilhados e do professor', async () => {
    const query = jest.fn(async (sql: string, _values?: unknown[]) => {
      if (sql.includes('INSERT INTO usuarios')) {
        return { rows: [{ id: '12' }], rowCount: 1 };
      }
      if (sql.includes('SELECT 1')) {
        return { rows: [{}], rowCount: 1 };
      }
      return {
        rows: [
          {
            trecho_id: '34',
            nome: 'Plano de ensino',
            conteudo: 'A prova ocorre na próxima semana.',
          },
        ],
        rowCount: 1,
      };
    });
    const client = { query };
    const postgres = {
      transaction: async <T>(
        operation: (transactionClient: PoolClient) => Promise<T>,
      ) => operation(client as unknown as PoolClient),
    } as unknown as PostgresService;
    const embeddings = {
      modelo: 'bge-m3',
      gerar: jest.fn(async () => [[0.1, 0.2]]),
    } as unknown as OllamaEmbeddingService;
    const service = new MateriaisService(postgres, embeddings);

    await expect(
      service.buscarContexto(professor, 'Quando acontece a prova?'),
    ).resolves.toEqual([
      {
        trechoDocumentoId: '34',
        documento: 'Plano de ensino',
        trecho: 'A prova ocorre na próxima semana.',
      },
    ]);

    expect(query.mock.calls[2]?.[0]).toContain(
      "documento.escopo = 'compartilhado'",
    );
    expect(query.mock.calls[2]?.[0]).toContain(
      "documento.escopo = 'privado' AND documento.usuario_id = $2",
    );
    expect(query.mock.calls[2]?.[1]).toEqual(['[0.1,0.2]', '12', 'bge-m3']);
  });

  it('não chama o modelo de embeddings quando não há materiais acessíveis', async () => {
    const query = jest.fn(async (sql: string, _values?: unknown[]) =>
      sql.includes('INSERT INTO usuarios')
        ? { rows: [{ id: '12' }], rowCount: 1 }
        : { rows: [], rowCount: 0 },
    );
    const client = { query };
    const postgres = {
      transaction: async <T>(
        operation: (transactionClient: PoolClient) => Promise<T>,
      ) => operation(client as unknown as PoolClient),
    } as unknown as PostgresService;
    const gerar = jest.fn(async () => [[0.1, 0.2]]);
    const embeddings = {
      modelo: 'bge-m3',
      gerar,
    } as unknown as OllamaEmbeddingService;
    const service = new MateriaisService(postgres, embeddings);

    await expect(
      service.buscarContexto(professor, 'Dúvida sobre uma avaliação'),
    ).resolves.toEqual([]);
    expect(gerar).not.toHaveBeenCalled();
  });
});
