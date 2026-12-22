import { BadGatewayException, BadRequestException, Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

interface CrossrefAuthor {
  given?: string;
  family?: string;
  name?: string;
}

interface CrossrefWork {
  DOI: string;
  title?: string[];
  author?: CrossrefAuthor[];
  issued?: { 'date-parts'?: number[][] };
  'container-title'?: string[];
  type?: string;
  publisher?: string;
  volume?: string;
  issue?: string;
  page?: string;
  URL?: string;
}

export interface CrossrefResult {
  doi: string;
  title: string;
  authors: string[];
  year: number | null;
  container: string | null;
  type: string;
  publisher: string | null;
  volume: string | null;
  issue: string | null;
  page: string | null;
  url: string | null;
}

@Injectable()
export class CrossrefService {
  private readonly logger = new Logger(CrossrefService.name);

  constructor(private readonly config: ConfigService) {}

  async search(query: string, limit: number) {
    const value = query.trim();
    if (value.length < 2) {
      throw new BadRequestException('Search query must contain at least 2 characters');
    }

    const url = new URL('https://api.crossref.org/works');
    url.searchParams.set('query.bibliographic', value);
    url.searchParams.set('rows', String(Math.min(Math.max(limit, 1), 20)));
    url.searchParams.set(
      'select',
      'DOI,title,author,issued,container-title,type,publisher,volume,issue,page,URL',
    );
    if (this.mailto) {
      url.searchParams.set('mailto', this.mailto);
    }

    try {
      const response = await fetch(url, {
        signal: AbortSignal.timeout(10000),
        headers: { 'User-Agent': `latex-studio/1.0 (${this.mailto || 'no-reply@latex.studio'})` },
      });

      if (!response.ok) {
        throw new BadGatewayException(`CrossRef responded with status ${response.status}`);
      }

      const payload = (await response.json()) as { message: { items: CrossrefWork[] } };
      return { items: payload.message.items.map((item) => this.mapWork(item)) };
    } catch (error) {
      if (error instanceof BadGatewayException) {
        throw error;
      }
      this.logger.warn(`CrossRef search failed: ${(error as Error).message}`);
      throw new BadGatewayException('CrossRef API is unavailable, try again later');
    }
  }

  async bibtex(doi: string) {
    const value = doi.trim();
    if (!value) {
      throw new BadRequestException('DOI is required');
    }

    try {
      const response = await fetch(
        `https://api.crossref.org/works/${encodeURIComponent(value)}/transform/application/x-bibtex`,
        {
          signal: AbortSignal.timeout(10000),
          headers: {
            Accept: 'text/plain',
            'User-Agent': `latex-studio/1.0 (${this.mailto || 'no-reply@latex.studio'})`,
          },
        },
      );
      if (response.ok) {
        const text = (await response.text()).trim();
        if (text) {
          return { doi: value, bibtex: text };
        }
      }
    } catch (error) {
      this.logger.warn(`CrossRef bibtex transform failed: ${(error as Error).message}`);
    }

    const work = await this.fetchWork(value);
    return { doi: value, bibtex: this.toBibtex(work) };
  }

  private async fetchWork(doi: string): Promise<CrossrefWork> {
    try {
      const response = await fetch(`https://api.crossref.org/works/${encodeURIComponent(doi)}`, {
        signal: AbortSignal.timeout(10000),
        headers: { 'User-Agent': `latex-studio/1.0 (${this.mailto || 'no-reply@latex.studio'})` },
      });
      if (!response.ok) {
        throw new BadGatewayException('Publication not found in CrossRef');
      }
      const payload = (await response.json()) as { message: CrossrefWork };
      return payload.message;
    } catch (error) {
      if (error instanceof BadGatewayException) {
        throw error;
      }
      throw new BadGatewayException('CrossRef API is unavailable, try again later');
    }
  }

  private mapWork(work: CrossrefWork): CrossrefResult {
    return {
      doi: work.DOI,
      title: work.title?.[0] ?? 'Untitled',
      authors: (work.author ?? []).map((author) =>
        [author.family, author.given].filter(Boolean).join(', ') || author.name || 'Unknown',
      ),
      year: work.issued?.['date-parts']?.[0]?.[0] ?? null,
      container: work['container-title']?.[0] ?? null,
      type: work.type ?? 'misc',
      publisher: work.publisher ?? null,
      volume: work.volume ?? null,
      issue: work.issue ?? null,
      page: work.page ?? null,
      url: work.URL ?? null,
    };
  }

  private toBibtex(work: CrossrefWork): string {
    const typeMap: Record<string, string> = {
      'journal-article': 'article',
      'proceedings-article': 'inproceedings',
      book: 'book',
      'book-chapter': 'incollection',
      dissertation: 'phdthesis',
      report: 'techreport',
      'posted-content': 'misc',
    };
    const entryType = typeMap[work.type ?? ''] ?? 'misc';
    const firstAuthor = work.author?.[0]?.family ?? 'unknown';
    const year = work.issued?.['date-parts']?.[0]?.[0] ?? 'n.d.';
    const titleWord = (work.title?.[0] ?? 'work')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '')
      .slice(0, 12);
    const key = `${firstAuthor.replace(/[^A-Za-z]/g, '').toLowerCase()}${year}${titleWord}`;

    const fields: Array<[string, string | undefined]> = [
      ['title', work.title?.[0]],
      [
        'author',
        (work.author ?? [])
          .map((author) => [author.family, author.given].filter(Boolean).join(', '))
          .join(' and '),
      ],
      ['journal', work['container-title']?.[0]],
      ['year', String(year)],
      ['volume', work.volume],
      ['number', work.issue],
      ['pages', work.page?.replace('-', '--')],
      ['publisher', work.publisher],
      ['doi', work.DOI],
      ['url', work.URL],
    ];

    const body = fields
      .filter(([, value]) => Boolean(value))
      .map(([name, value]) => `  ${name} = {${this.escapeLatex(value as string)}}`)
      .join(',\n');

    return `@${entryType}{${key},\n${body}\n}`;
  }

  private escapeLatex(value: string): string {
    return value.replace(/([&%$#_{}])/g, '\\$1').replace(/~/g, '\\textasciitilde{}');
  }

  private get mailto(): string {
    return this.config.get<string>('CROSSREF_MAILTO') ?? '';
  }
}
