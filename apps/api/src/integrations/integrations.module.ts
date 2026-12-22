import { Module } from '@nestjs/common';
import { NotificationsModule } from '../notifications/notifications.module';
import { CrossrefController } from './crossref/crossref.controller';
import { CrossrefService } from './crossref/crossref.service';
import { GithubController } from './github/github.controller';
import { GithubService } from './github/github.service';

@Module({
  imports: [NotificationsModule],
  controllers: [CrossrefController, GithubController],
  providers: [CrossrefService, GithubService],
})
export class IntegrationsModule {}
