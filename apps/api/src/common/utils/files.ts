import { BadRequestException } from '@nestjs/common';
import { extname, normalize, sep } from 'node:path';

export interface FlatFile {
  id: string;
  projectId: string;
  parentId: string | null;
  name: string;
  type: 'FILE' | 'FOLDER';
  size: number;
  mimeType: string | null;
  updatedAt: Date;
}

export interface FileNode {
  id: string;
  name: string;
  type: 'FILE' | 'FOLDER';
  parentId: string | null;
  size: number;
  mimeType: string | null;
  updatedAt: Date;
  children: FileNode[];
}

const TEXT_EXTENSIONS = new Set([
  '.tex',
  '.bib',
  '.cls',
  '.sty',
  '.bst',
  '.txt',
  '.md',
  '.csv',
  '.json',
  '.yaml',
  '.yml',
  '.ts',
  '.js',
  '.sh',
]);

const MIME_BY_EXTENSION: Record<string, string> = {
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.gif': 'image/gif',
  '.svg': 'image/svg+xml',
  '.pdf': 'application/pdf',
  '.eps': 'application/postscript',
  '.zip': 'application/zip',
  '.bib': 'text/plain',
  '.tex': 'text/plain',
};

export const MAX_FILE_NAME_LENGTH = 64;

export function assertValidFileName(name: string): string {
  const trimmed = name.trim();
  if (!trimmed) {
    throw new BadRequestException('File name cannot be empty');
  }
  if (trimmed.length > MAX_FILE_NAME_LENGTH) {
    throw new BadRequestException(`File name cannot exceed ${MAX_FILE_NAME_LENGTH} characters`);
  }
  if (trimmed === '.' || trimmed === '..') {
    throw new BadRequestException('Invalid file name');
  }
  if (/[\\/:*?"<>|\u0000-\u001f]/.test(trimmed)) {
    throw new BadRequestException('File name contains forbidden characters');
  }
  return trimmed;
}

export function assertValidPath(path: string): string {
  const normalized = normalize(path).replace(/\\/g, '/');
  if (normalized.startsWith('..') || normalized.includes('../') || normalized.startsWith('/')) {
    throw new BadRequestException('Invalid file path');
  }
  return normalized;
}

export function isTextFile(name: string): boolean {
  return TEXT_EXTENSIONS.has(extname(name).toLowerCase());
}

export function mimeForFile(name: string): string {
  return MIME_BY_EXTENSION[extname(name).toLowerCase()] ?? 'application/octet-stream';
}

export function withCopySuffix(name: string): string {
  const ext = extname(name);
  const base = ext ? name.slice(0, -ext.length) : name;
  return `${base} (copy)${ext}`;
}

export function buildFileTree(files: FlatFile[]): FileNode[] {
  const nodes = new Map<string, FileNode>();
  for (const file of files) {
    nodes.set(file.id, {
      id: file.id,
      name: file.name,
      type: file.type,
      parentId: file.parentId,
      size: file.size,
      mimeType: file.mimeType,
      updatedAt: file.updatedAt,
      children: [],
    });
  }

  const roots: FileNode[] = [];
  for (const node of nodes.values()) {
    if (node.parentId && nodes.has(node.parentId)) {
      nodes.get(node.parentId)!.children.push(node);
    } else {
      roots.push(node);
    }
  }

  const sortNodes = (items: FileNode[]) => {
    items.sort((a, b) => {
      if (a.type !== b.type) {
        return a.type === 'FOLDER' ? -1 : 1;
      }
      return a.name.localeCompare(b.name, 'en', { sensitivity: 'base' });
    });
    items.forEach((item) => sortNodes(item.children));
  };
  sortNodes(roots);

  return roots;
}

export function joinStoragePath(...parts: string[]): string {
  return parts.filter(Boolean).join(sep);
}
