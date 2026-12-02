import {
  Controller,
  Delete,
  Get,
  Param,
  Post,
  Req,
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { memoryStorage } from 'multer';
import type { ProfessorRequest } from '../auth/firebase-professor.guard';
import { FirebaseAdminGuard } from '../auth/firebase-admin.guard';
import { FirebaseProfessorGuard } from '../auth/firebase-professor.guard';
import { MateriaisService } from './materiais.service';

const ARQUIVO_INTERCEPTOR = FileInterceptor('arquivo', {
  storage: memoryStorage(),
  limits: { fileSize: 10 * 1024 * 1024, files: 1 },
});

@Controller('materiais')
export class MateriaisController {
  constructor(private readonly materiais: MateriaisService) {}

  @Get()
  @UseGuards(FirebaseProfessorGuard)
  listar(@Req() request: ProfessorRequest) {
    return this.materiais.listarMateriais(request.professor);
  }

  @Post()
  @UseGuards(FirebaseProfessorGuard)
  @UseInterceptors(ARQUIVO_INTERCEPTOR)
  criarPrivado(
    @Req() request: ProfessorRequest,
    @UploadedFile() arquivo?: Express.Multer.File,
  ) {
    return this.materiais.criarMaterial(arquivo, 'privado', request.professor);
  }

  @Delete(':id')
  @UseGuards(FirebaseProfessorGuard)
  removerPrivado(@Param('id') id: string, @Req() request: ProfessorRequest) {
    return this.materiais.removerMaterialPrivado(id, request.professor);
  }
}

@Controller('admin/materiais')
@UseGuards(FirebaseAdminGuard)
export class MateriaisAdminController {
  constructor(private readonly materiais: MateriaisService) {}

  @Get()
  listarCompartilhados() {
    return this.materiais.listarMateriaisCompartilhados();
  }

  @Post()
  @UseInterceptors(ARQUIVO_INTERCEPTOR)
  criarCompartilhado(@UploadedFile() arquivo?: Express.Multer.File) {
    return this.materiais.criarMaterial(arquivo, 'compartilhado');
  }

  @Delete(':id')
  removerCompartilhado(@Param('id') id: string) {
    return this.materiais.removerMaterialCompartilhado(id);
  }
}
