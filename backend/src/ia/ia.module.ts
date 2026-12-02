import { HttpModule } from '@nestjs/axios';
import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { IaController } from './ia.controller';
import { IaService } from './ia.service';
import { MODELO_PROVIDER } from './providers/modelo.provider';
import { OllamaProvider } from './providers/ollama.provider';
import { OllamaEmbeddingService } from './providers/ollama-embedding.service';

@Module({
  imports: [HttpModule, ConfigModule],
  controllers: [IaController],
  providers: [
    IaService,
    OllamaEmbeddingService,
    {
      provide: MODELO_PROVIDER,
      useClass: OllamaProvider,
    },
  ],
  exports: [MODELO_PROVIDER, OllamaEmbeddingService],
})
export class IaModule {}
