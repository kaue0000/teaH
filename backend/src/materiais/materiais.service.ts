import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type { PoolClient } from 'pg';
import pdfParse from 'pdf-parse';
import type { AuthenticatedProfessor } from '../auth/firebase-professor.guard';
import { PostgresService } from '../database/postgres.service';
import { OllamaEmbeddingService } from '../ia/providers/ollama-embedding.service';
import { protegerDadosSensiveis } from '../chamados/sugestao-resposta/sugestao-resposta.prompt';
import { dividirEmTrechos } from './chunking';
import { formatarPaginaPdf, normalizarTextoMaterial } from './pdf-layout';

const TAMANHO_MAXIMO_ARQUIVO = 10 * 1024 * 1024;
const TAMANHO_MAXIMO_TEXTO = 300_000;
const TAMANHO_LOTE_EMBEDDINGS = 16;
const TRECHOS_POR_INSERCAO = 30;

export type EscopoMaterial = 'privado' | 'compartilhado';

interface IdRow {
  id: string;
}

interface MaterialRow {
  id: string;
  nome: string;
  escopo: EscopoMaterial;
  tipo_mime: string | null;
  criado_em: Date;
  quantidade_trechos?: number;
}

export interface FonteRag {
  trechoDocumentoId: string;
  documento: string;
  trecho: string;
}

interface TrechoRow {
  trecho_id: string;
  nome: string;
  conteudo: string;
}

@Injectable()
export class MateriaisService {
  constructor(
    private readonly postgres: PostgresService,
    private readonly embeddings: OllamaEmbeddingService,
  ) {}

  async criarMaterial(
    arquivo: Express.Multer.File | undefined,
    escopo: EscopoMaterial,
    professor?: AuthenticatedProfessor,
  ) {
    if (escopo === 'privado' && !professor) {
      throw new BadRequestException(
        'O professor responsável pelo material privado é obrigatório.',
      );
    }
    if (!arquivo) {
      throw new BadRequestException('Envie um arquivo PDF ou TXT.');
    }
    const nome = this.validarArquivo(arquivo);
    const textoExtraido = await this.extrairTexto(arquivo);
    const conteudo = normalizarTextoMaterial(
      protegerDadosSensiveis(textoExtraido),
    );

    if (!conteudo) {
      throw new BadRequestException(
        'O documento não contém texto para indexar.',
      );
    }
    if (conteudo.length > TAMANHO_MAXIMO_TEXTO) {
      throw new BadRequestException(
        'O documento excede o limite de 300.000 caracteres.',
      );
    }

    const trechos = dividirEmTrechos(conteudo);
    const vetores = await this.gerarEmbeddings(trechos);

    return this.postgres.transaction(async (client) => {
      const usuarioId =
        escopo === 'privado' && professor
          ? await this.obterUsuarioId(client, professor)
          : null;
      await client.query(
        `UPDATE documentos
         SET ativo = FALSE
         WHERE nome = $1 AND escopo = $2
           AND (($3::bigint IS NULL AND usuario_id IS NULL) OR usuario_id = $3)
           AND ativo = TRUE`,
        [nome, escopo, usuarioId],
      );
      const documento = await client.query<IdRow>(
        `INSERT INTO documentos (usuario_id, nome, tipo_mime, conteudo, escopo)
         VALUES ($1, $2, $3, $4, $5)
         RETURNING id`,
        [usuarioId, nome, arquivo.mimetype, conteudo, escopo],
      );
      const documentoId = documento.rows[0].id;

      for (
        let inicio = 0;
        inicio < trechos.length;
        inicio += TRECHOS_POR_INSERCAO
      ) {
        const valores: unknown[] = [];
        const placeholders = trechos
          .slice(inicio, inicio + TRECHOS_POR_INSERCAO)
          .map((trecho, indice) => {
            const posicao = inicio + indice;
            const base = valores.length;
            valores.push(
              documentoId,
              posicao,
              trecho,
              this.formatarVetor(vetores[posicao]),
              this.embeddings.modelo,
            );
            return `($${base + 1}, $${base + 2}, $${base + 3}, $${base + 4}::vector, $${base + 5})`;
          });
        await client.query(
          `INSERT INTO trechos_documento
             (documento_id, posicao, conteudo, embedding, embedding_model)
           VALUES ${placeholders.join(', ')}`,
          valores,
        );
      }

      return {
        id: documentoId,
        nome,
        escopo,
        tipoMime: arquivo.mimetype,
        quantidadeTrechos: trechos.length,
      };
    });
  }

  async listarMateriais(professor: AuthenticatedProfessor) {
    return this.postgres.transaction(async (client) => {
      const usuarioId = await this.obterUsuarioId(client, professor);
      const resultado = await client.query<MaterialRow>(
        `SELECT documento.id,
                documento.nome,
                documento.escopo,
                documento.tipo_mime,
                documento.criado_em,
                COUNT(trecho.id)::integer AS quantidade_trechos
         FROM documentos AS documento
         LEFT JOIN trechos_documento AS trecho
           ON trecho.documento_id = documento.id
         WHERE documento.ativo = TRUE
           AND (
             documento.escopo = 'compartilhado'
             OR (documento.escopo = 'privado' AND documento.usuario_id = $1)
           )
         GROUP BY documento.id
         ORDER BY documento.criado_em DESC`,
        [usuarioId],
      );
      return resultado.rows.map((material) => this.formatarMaterial(material));
    });
  }

  async listarMateriaisCompartilhados() {
    const resultado = await this.postgres.query<MaterialRow>(
      `SELECT documento.id,
              documento.nome,
              documento.escopo,
              documento.tipo_mime,
              documento.criado_em,
              COUNT(trecho.id)::integer AS quantidade_trechos
       FROM documentos AS documento
       LEFT JOIN trechos_documento AS trecho
         ON trecho.documento_id = documento.id
       WHERE documento.escopo = 'compartilhado'
         AND documento.ativo = TRUE
       GROUP BY documento.id
       ORDER BY documento.criado_em DESC`,
    );
    return resultado.rows.map((material) => this.formatarMaterial(material));
  }

  async removerMaterialPrivado(
    id: string,
    professor: AuthenticatedProfessor,
  ): Promise<void> {
    await this.postgres.transaction(async (client) => {
      const usuarioId = await this.obterUsuarioId(client, professor);
      await this.removerMaterial(
        client,
        id,
        usuarioId,
        'privado',
        'Material privado não encontrado.',
      );
    });
  }

  async removerMaterialCompartilhado(id: string): Promise<void> {
    await this.postgres.transaction(async (client) => {
      await this.removerMaterial(
        client,
        id,
        null,
        'compartilhado',
        'Material compartilhado não encontrado.',
      );
    });
  }

  async buscarContexto(
    professor: AuthenticatedProfessor | undefined,
    texto: string,
  ): Promise<FonteRag[]> {
    const consulta = protegerDadosSensiveis(texto).trim();
    if (!professor || !consulta) {
      return [];
    }

    return this.postgres.transaction(async (client) => {
      const usuarioId = await this.obterUsuarioId(client, professor);
      const materiais = await client.query(
        `SELECT 1
         FROM documentos
         WHERE ativo = TRUE
           AND (escopo = 'compartilhado'
            OR (escopo = 'privado' AND usuario_id = $1))
         LIMIT 1`,
        [usuarioId],
      );
      if (!materiais.rowCount) {
        return [];
      }

      const [vetor] = await this.embeddings.gerar([consulta]);
      const resultado = await client.query<TrechoRow>(
        `SELECT trecho.id AS trecho_id,
                documento.nome,
                trecho.conteudo
         FROM trechos_documento AS trecho
         JOIN documentos AS documento ON documento.id = trecho.documento_id
         WHERE trecho.embedding IS NOT NULL
           AND trecho.embedding_model = $3
           AND documento.ativo = TRUE
           AND (
             documento.escopo = 'compartilhado'
             OR (documento.escopo = 'privado' AND documento.usuario_id = $2)
           )
         ORDER BY trecho.embedding <=> $1::vector
         LIMIT 4`,
        [this.formatarVetor(vetor), usuarioId, this.embeddings.modelo],
      );

      return resultado.rows.map((trecho) => ({
        trechoDocumentoId: trecho.trecho_id,
        documento: trecho.nome,
        trecho: trecho.conteudo,
      }));
    });
  }

  private async removerMaterial(
    client: PoolClient,
    id: string,
    usuarioId: string | null,
    escopo: EscopoMaterial,
    mensagemNaoEncontrado: string,
  ): Promise<void> {
    const materialId = this.validarId(id);
    const material = await client.query<IdRow>(
      `SELECT id
       FROM documentos
       WHERE id = $1 AND escopo = $2
         AND ativo = TRUE
         AND (($3::bigint IS NULL AND usuario_id IS NULL) OR usuario_id = $3)
       FOR UPDATE`,
      [materialId, escopo, usuarioId],
    );
    if (!material.rowCount) {
      throw new NotFoundException(mensagemNaoEncontrado);
    }

    const fontesUsadas = await client.query(
      `SELECT 1
       FROM sugestao_fontes AS fonte
       JOIN trechos_documento AS trecho
         ON trecho.id = fonte.trecho_documento_id
       WHERE trecho.documento_id = $1
       LIMIT 1`,
      [materialId],
    );
    if (fontesUsadas.rowCount) {
      throw new ConflictException(
        'Não é possível remover um material usado por sugestões já geradas.',
      );
    }

    await client.query('DELETE FROM documentos WHERE id = $1', [materialId]);
  }

  private async gerarEmbeddings(trechos: string[]): Promise<number[][]> {
    const vetores: number[][] = [];
    for (
      let inicio = 0;
      inicio < trechos.length;
      inicio += TAMANHO_LOTE_EMBEDDINGS
    ) {
      vetores.push(
        ...(await this.embeddings.gerar(
          trechos.slice(inicio, inicio + TAMANHO_LOTE_EMBEDDINGS),
        )),
      );
    }
    return vetores;
  }

  private validarArquivo(arquivo: Express.Multer.File): string {
    if (arquivo.size > TAMANHO_MAXIMO_ARQUIVO) {
      throw new BadRequestException('O arquivo ultrapassa o limite de 10 MB.');
    }
    if (!['application/pdf', 'text/plain'].includes(arquivo.mimetype)) {
      throw new BadRequestException('Envie um arquivo PDF ou TXT.');
    }

    const nome = arquivo.originalname.split(/[\\/]/).pop()?.trim();
    if (!nome || nome.length > 255) {
      throw new BadRequestException('O nome do arquivo é inválido.');
    }
    return nome;
  }

  private async extrairTexto(arquivo: Express.Multer.File): Promise<string> {
    if (arquivo.mimetype === 'text/plain') {
      return arquivo.buffer.toString('utf8');
    }

    try {
      const resultado = await pdfParse(arquivo.buffer, {
        pagerender: async (pagina) => {
          const conteudo = await pagina.getTextContent({
            normalizeWhitespace: true,
            disableCombineTextItems: false,
          });
          return formatarPaginaPdf(conteudo.items);
        },
      });
      return resultado.text;
    } catch {
      throw new BadRequestException('Não foi possível ler o arquivo PDF.');
    }
  }

  private async obterUsuarioId(
    client: PoolClient,
    professor: AuthenticatedProfessor,
  ): Promise<string> {
    const resultado = await client.query<IdRow>(
      `INSERT INTO usuarios (papel, nome, email, firebase_uid)
       VALUES ('professor', $1, $2, $3)
       ON CONFLICT (firebase_uid) DO UPDATE
         SET papel = 'professor',
             nome = EXCLUDED.nome,
             email = EXCLUDED.email,
             atualizado_em = NOW()
       RETURNING id`,
      [professor.nome, professor.email, professor.uid],
    );
    return resultado.rows[0].id;
  }

  private formatarVetor(vetor: number[]): string {
    if (!vetor.length || !vetor.every(Number.isFinite)) {
      throw new BadRequestException(
        'O modelo de embeddings retornou um vetor inválido.',
      );
    }
    return `[${vetor.join(',')}]`;
  }

  private validarId(id: string): string {
    if (!/^\d+$/.test(id)) {
      throw new NotFoundException('Material não encontrado.');
    }
    return id;
  }

  private formatarMaterial(material: MaterialRow) {
    return {
      id: material.id,
      nome: material.nome,
      escopo: material.escopo,
      tipoMime: material.tipo_mime,
      criadoEm: material.criado_em,
      quantidadeTrechos: material.quantidade_trechos ?? 0,
    };
  }
}
