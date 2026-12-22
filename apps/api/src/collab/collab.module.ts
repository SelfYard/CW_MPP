import { Module } from '@nestjs/common';
import { CollabGateway } from './collab.gateway';

@Module({
  providers: [CollabGateway],
  exports: [CollabGateway],
})
export class CollabModule {}
