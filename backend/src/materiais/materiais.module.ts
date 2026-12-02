import { Module } from '@nestjs/common';
import { FirebaseAuthModule } from '../auth/firebase-auth.module';
import { DatabaseModule } from '../database/database.module';
import { IaModule } from '../ia/ia.module';
import {
  MateriaisAdminController,
  MateriaisController,
} from './materiais.controller';
import { MateriaisService } from './materiais.service';

@Module({
  imports: [FirebaseAuthModule, DatabaseModule, IaModule],
  controllers: [MateriaisController, MateriaisAdminController],
  providers: [MateriaisService],
  exports: [MateriaisService],
})
export class MateriaisModule {}
