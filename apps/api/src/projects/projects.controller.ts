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
} from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { AuthUser, CurrentUser, Public } from '../common/decorators/public.decorator';
import {
  AddMemberDto,
  CreateProjectDto,
  FavoriteDto,
  ListProjectsDto,
  ShareLinkDto,
  UpdateMemberRoleDto,
  UpdateProjectDto,
} from './dto/projects.dto';
import { ProjectsService } from './projects.service';

@ApiTags('projects')
@Controller('projects')
export class ProjectsController {
  constructor(private readonly projects: ProjectsService) {}

  @Get()
  @ApiOperation({ summary: 'List projects with search, filtering, sorting and pagination' })
  list(@CurrentUser() user: AuthUser, @Query() query: ListProjectsDto) {
    return this.projects.list(user.id, query);
  }

  @Post()
  @ApiOperation({ summary: 'Create a project from a template' })
  create(@CurrentUser() user: AuthUser, @Body() dto: CreateProjectDto) {
    return this.projects.create(user.id, dto);
  }

  @Get(':id')
  @ApiOperation({ summary: 'Get a project with the file tree and members' })
  get(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.projects.get(user.id, id);
  }

  @Patch(':id')
  update(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateProjectDto,
  ) {
    return this.projects.update(user.id, id, dto);
  }

  @Delete(':id')
  remove(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.projects.remove(user.id, id);
  }

  @Post(':id/duplicate')
  duplicate(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.projects.duplicate(user.id, id);
  }

  @Post(':id/favorite')
  setFavorite(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: FavoriteDto,
  ) {
    return this.projects.setFavorite(user.id, id, dto.value);
  }

  @Post(':id/members')
  addMember(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: AddMemberDto,
  ) {
    return this.projects.addMember(id, user, dto);
  }

  @Patch(':id/members/:memberId')
  updateMemberRole(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Param('memberId', ParseUUIDPipe) memberId: string,
    @Body() dto: UpdateMemberRoleDto,
  ) {
    return this.projects.updateMemberRole(id, user, memberId, dto);
  }

  @Delete(':id/members/:memberId')
  removeMember(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Param('memberId', ParseUUIDPipe) memberId: string,
  ) {
    return this.projects.removeMember(id, user, memberId);
  }

  @Post(':id/share-link')
  createShareLink(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: ShareLinkDto,
  ) {
    return this.projects.createShareLink(id, user, dto);
  }

  @Delete(':id/share-link')
  revokeShareLink(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.projects.revokeShareLink(id, user);
  }
}

@ApiTags('share')
@Controller('share')
export class ShareController {
  constructor(private readonly projects: ProjectsService) {}

  @Public()
  @Get(':token')
  @ApiOperation({ summary: 'Public information about a shared project' })
  get(@Param('token') token: string) {
    return this.projects.getByShareToken(token);
  }

  @Post(':token/join')
  join(@CurrentUser() user: AuthUser, @Param('token') token: string) {
    return this.projects.joinByShareToken(user.id, token);
  }
}
