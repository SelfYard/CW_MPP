import { Module } from '@nestjs/common';
import { CollabModule } from '../collab/collab.module';
import { MailModule } from '../mail/mail.module';
import { NotificationsModule } from '../notifications/notifications.module';
import { ProjectsController, ShareController } from './projects.controller';
import { ProjectsService } from './projects.service';

@Module({
  imports: [NotificationsModule, CollabModule, MailModule],
  controllers: [ProjectsController, ShareController],
  providers: [ProjectsService],
  exports: [ProjectsService],
})
export class ProjectsModule {}
