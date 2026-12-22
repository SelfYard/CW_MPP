import { Global, Module } from '@nestjs/common';
import { FileVersionsService } from './versions.service';

@Global()
@Module({
  providers: [FileVersionsService],
  exports: [FileVersionsService],
})
export class VersionsModule {}
