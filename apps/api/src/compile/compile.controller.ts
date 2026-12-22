import { Controller, Get, Param, ParseUUIDPipe, Post, Res } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { Response } from 'express';
import { AuthUser, CurrentUser } from '../common/decorators/public.decorator';
import { CompileService } from './compile.service';

@ApiTags('compile')
@Controller()
export class CompileController {
  constructor(private readonly compileService: CompileService) {}

  @Get('compile/capabilities')
  @ApiOperation({ summary: 'Check whether a TeX distribution is available on the server' })
  capabilities() {
    return this.compileService.capabilities();
  }

  @Post('projects/:projectId/compile')
  @ApiOperation({ summary: 'Compile the project into PDF' })
  compile(@CurrentUser() user: AuthUser, @Param('projectId', ParseUUIDPipe) projectId: string) {
    return this.compileService.compile(user.id, projectId);
  }

  @Get('projects/:projectId/pdf')
  @ApiOperation({ summary: 'Download the latest compiled PDF' })
  async pdf(
    @CurrentUser() user: AuthUser,
    @Param('projectId', ParseUUIDPipe) projectId: string,
    @Res() res: Response,
  ) {
    const buffer = await this.compileService.readPdf(user.id, projectId);
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('Content-Disposition', 'inline; filename="document.pdf"');
    res.end(buffer);
  }
}
