import { Module } from '@nestjs/common';
import { CollabModule } from '../collab/collab.module';
import { NotificationsModule } from '../notifications/notifications.module';
import { ProjectsModule } from '../projects/projects.module';
import { FilesController } from './files.controller';
import { FilesService } from './files.service';

@Module({
  imports: [ProjectsModule, NotificationsModule, CollabModule],
  controllers: [FilesController],
  providers: [FilesService],
})
export class FilesModule {}
