import { Controller, Get, Query } from '@nestjs/common';
import { ApiOperation, ApiQuery, ApiTags } from '@nestjs/swagger';
import { CrossrefService } from './crossref.service';

@ApiTags('integrations')
@Controller('integrations/crossref')
export class CrossrefController {
  constructor(private readonly crossref: CrossrefService) {}

  @Get('search')
  @ApiOperation({ summary: 'Search publications in CrossRef' })
  @ApiQuery({ name: 'q', required: true })
  @ApiQuery({ name: 'limit', required: false })
  search(@Query('q') query = '', @Query('limit') limit = '10') {
    return this.crossref.search(query, Number(limit) || 10);
  }

  @Get('bibtex')
  @ApiOperation({ summary: 'Generate a BibTeX entry for a DOI' })
  @ApiQuery({ name: 'doi', required: true })
  bibtex(@Query('doi') doi = '') {
    return this.crossref.bibtex(doi);
  }
}
