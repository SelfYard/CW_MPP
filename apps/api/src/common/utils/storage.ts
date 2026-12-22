import { join, resolve } from 'node:path';

export function storageRoot(): string {
  return resolve(process.env.STORAGE_DIR ?? './storage');
}

export function projectUploadDir(projectId: string): string {
  return join(storageRoot(), 'projects', projectId);
}

export function buildPdfPath(projectId: string): string {
  return join(storageRoot(), 'builds', `${projectId}.pdf`);
}
