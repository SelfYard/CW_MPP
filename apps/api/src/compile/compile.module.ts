import { Module } from '@nestjs/common';
import { CollabModule } from '../collab/collab.module';
import { ProjectsModule } from '../projects/projects.module';
import { CompileController } from './compile.controller';
import { CompileService } from './compile.service';

@Module({
  imports: [ProjectsModule, CollabModule],
  controllers: [CompileController],
  providers: [CompileService],
})
export class CompileModule {}
