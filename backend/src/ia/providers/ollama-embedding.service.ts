import { HttpService } from '@nestjs/axios';
import {
  BadGatewayException,
  GatewayTimeoutException,
  Injectable,
  ServiceUnavailableException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import axios from 'axios';

interface OllamaEmbeddingResponse {
  embeddings?: number[][];
}

@Injectable()
export class OllamaEmbeddingService {
  constructor(
    private readonly http: HttpService,
    private readonly config: ConfigService,
  ) {}

  get modelo(): string {
    return this.config.get<string>('EMBEDDING_MODEL') ?? 'bge-m3';
  }

  async gerar(textos: string[]): Promise<number[][]> {
    if (!textos.length) {
      return [];
    }

    const baseUrl = this.config.getOrThrow<string>('OLLAMA_BASE_URL');
    const model = this.modelo;
    const timeout = Number(
      this.config.get<string>('OLLAMA_TIMEOUT_MS') ?? '120000',
    );

    try {
      const response = await this.http.axiosRef.post<OllamaEmbeddingResponse>(
        `${baseUrl}/api/embed`,
        { model, input: textos },
        { timeout },
      );
      const embeddings = response.data.embeddings;
      const dimensao = embeddings?.[0]?.length;
      if (
        !Array.isArray(embeddings) ||
        embeddings.length !== textos.length ||
        !dimensao ||
        embeddings.some(
          (vetor) =>
            !Array.isArray(vetor) ||
            vetor.length !== dimensao ||
            !vetor.every(Number.isFinite),
        )
      ) {
        throw new BadGatewayException(
          'O modelo de embeddings retornou uma resposta inválida.',
        );
      }

      return embeddings;
    } catch (error: unknown) {
      if (error instanceof BadGatewayException) {
        throw error;
      }
      if (axios.isAxiosError(error)) {
        if (error.code === 'ECONNABORTED' || error.code === 'ETIMEDOUT') {
          throw new GatewayTimeoutException(
            'Tempo limite ao gerar embeddings.',
          );
        }
        if (error.code === 'ECONNREFUSED') {
          throw new ServiceUnavailableException(
            'Servidor de IA indisponível para gerar embeddings.',
          );
        }
      }
      throw new BadGatewayException('Falha ao gerar embeddings.');
    }
  }
}
