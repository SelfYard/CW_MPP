import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  Res,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiBody, ApiConsumes, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Response } from 'express';
import { AuthUser, CurrentUser } from '../common/decorators/public.decorator';
import { CreateFileDto, CreateVersionDto, ListFilesDto, UpdateFileDto } from './dto/files.dto';
import { FilesService } from './files.service';

@ApiTags('files')
@Controller()
export class FilesController {
  constructor(private readonly files: FilesService) {}

  @Get('projects/:projectId/files')
  @ApiOperation({ summary: 'File tree of a project, optionally filtered by a search query' })
  list(
    @CurrentUser() user: AuthUser,
    @Param('projectId', ParseUUIDPipe) projectId: string,
    @Query() query: ListFilesDto,
  ) {
    return this.files.list(user.id, projectId, query);
  }

  @Post('projects/:projectId/files')
  @ApiOperation({ summary: 'Create a file or a folder' })
  create(
    @CurrentUser() user: AuthUser,
    @Param('projectId', ParseUUIDPipe) projectId: string,
    @Body() dto: CreateFileDto,
  ) {
    return this.files.create(user.id, projectId, dto);
  }

  @Post('projects/:projectId/files/upload')
  @ApiOperation({ summary: 'Upload an asset (image, bibliography or class file)' })
  @ApiConsumes('multipart/form-data')
  @ApiBody({
    schema: {
      type: 'object',
      properties: {
        file: { type: 'string', format: 'binary' },
        parentId: { type: 'string', format: 'uuid' },
      },
    },
  })
  @UseInterceptors(FileInterceptor('file', { limits: { fileSize: 25 * 1024 * 1024 } }))
  upload(
    @CurrentUser() user: AuthUser,
    @Param('projectId', ParseUUIDPipe) projectId: string,
    @UploadedFile() file: Express.Multer.File | undefined,
    @Body('parentId', new ParseUUIDPipe({ optional: true })) parentId?: string,
  ) {
    return this.files.upload(user.id, projectId, file, parentId);
  }

  @Get('projects/:projectId/archive')
  @ApiOperation({ summary: 'Download the whole project as a zip archive' })
  archive(
    @CurrentUser() user: AuthUser,
    @Param('projectId', ParseUUIDPipe) projectId: string,
    @Res() res: Response,
  ) {
    return this.files.archive(user.id, projectId, res);
  }

  @Get('files/:id')
  get(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.files.get(user.id, id);
  }

  @Patch('files/:id')
  update(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateFileDto,
  ) {
    return this.files.update(user.id, id, dto);
  }

  @Delete('files/:id')
  remove(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.files.remove(user.id, id);
  }

  @Get('files/:id/download')
  download(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Res() res: Response,
  ) {
    return this.files.download(user.id, id, res);
  }

  @Get('files/:id/versions')
  @ApiOperation({ summary: 'Version history of a file' })
  listVersions(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.files.listVersions(user.id, id);
  }

  @Post('files/:id/versions')
  @ApiOperation({ summary: 'Create a manual snapshot' })
  createVersion(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: CreateVersionDto,
  ) {
    return this.files.createVersion(user.id, id, dto.label);
  }

  @Get('files/:id/versions/:versionId')
  getVersion(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Param('versionId', ParseUUIDPipe) versionId: string,
  ) {
    return this.files.getVersion(user.id, id, versionId);
  }

  @Post('files/:id/versions/:versionId/restore')
  @ApiOperation({ summary: 'Restore a file from a snapshot' })
  restore(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Param('versionId', ParseUUIDPipe) versionId: string,
  ) {
    return this.files.restoreVersion(user.id, id, versionId, user);
  }
}
