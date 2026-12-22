import { Body, Controller, Delete, Get, Post } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { AuthUser, CurrentUser } from '../../common/decorators/public.decorator';
import { ExportToGithubDto } from './github.dto';
import { GithubService } from './github.service';

@ApiTags('integrations')
@Controller('integrations/github')
export class GithubController {
  constructor(private readonly github: GithubService) {}

  @Get('status')
  @ApiOperation({ summary: 'GitHub connection status of the current user' })
  status(@CurrentUser() user: AuthUser) {
    return this.github.status(user.id);
  }

  @Delete('connection')
  @ApiOperation({ summary: 'Unlink the GitHub account' })
  disconnect(@CurrentUser() user: AuthUser) {
    return this.github.disconnect(user.id);
  }

  @Post('export')
  @ApiOperation({ summary: 'Export a project to a new GitHub repository' })
  export(@CurrentUser() user: AuthUser, @Body() dto: ExportToGithubDto) {
    return this.github.exportProject(user.id, dto);
  }
}
