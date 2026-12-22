import type {
  AuthResponse,
  Capabilities,
  CompileResult,
  FileContent,
  FileNode,
  GithubStatus,
  Member,
  NotificationItem,
  NotificationsResponse,
  ProjectDetail,
  ProjectListResponse,
  ProjectSummary,
  CrossrefWork,
  SharedProject,
  TemplateId,
  User,
  Version,
} from './types';

const API_BASE = (import.meta.env.VITE_API_URL as string | undefined) ?? '/api';
const STORAGE_KEY = 'latex-studio.auth';

export interface StoredAuth {
  accessToken: string;
  refreshToken: string;
  user: User;
}

export function getStoredAuth(): StoredAuth | null {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return raw ? (JSON.parse(raw) as StoredAuth) : null;
  } catch {
    return null;
  }
}

export function setStoredAuth(value: StoredAuth): void {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(value));
}

export function clearStoredAuth(): void {
  localStorage.removeItem(STORAGE_KEY);
}

export function getAccessToken(): string | null {
  return getStoredAuth()?.accessToken ?? null;
}

export class ApiError extends Error {
  status: number;
  details: string[];

  constructor(status: number, message: string, details: string[] = []) {
    super(message);
    this.status = status;
    this.details = details;
  }
}

async function refreshTokens(): Promise<boolean> {
  const stored = getStoredAuth();
  if (!stored?.refreshToken) {
    return false;
  }

  const response = await fetch(`${API_BASE}/auth/refresh`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ refreshToken: stored.refreshToken }),
  });

  if (!response.ok) {
    clearStoredAuth();
    window.dispatchEvent(new Event('auth:expired'));
    return false;
  }

  const data = (await response.json()) as AuthResponse;
  setStoredAuth({ accessToken: data.accessToken, refreshToken: data.refreshToken, user: data.user });
  window.dispatchEvent(new CustomEvent('auth:updated', { detail: data.user }));
  return true;
}

interface RequestOptions {
  method?: string;
  body?: unknown;
  formData?: FormData;
  retry?: boolean;
}

async function request<T>(path: string, options: RequestOptions = {}): Promise<T> {
  const stored = getStoredAuth();
  const headers: Record<string, string> = {};

  if (stored?.accessToken) {
    headers.Authorization = `Bearer ${stored.accessToken}`;
  }

  let body: BodyInit | undefined;
  if (options.formData) {
    body = options.formData;
  } else if (options.body !== undefined) {
    headers['Content-Type'] = 'application/json';
    body = JSON.stringify(options.body);
  }

  const response = await fetch(`${API_BASE}${path}`, {
    method: options.method ?? (body ? 'POST' : 'GET'),
    headers,
    body,
  });

  if (response.status === 401 && options.retry !== false && stored?.refreshToken) {
    const refreshed = await refreshTokens();
    if (refreshed) {
      return request<T>(path, { ...options, retry: false });
    }
  }

  if (response.status === 204) {
    return undefined as T;
  }

  const text = await response.text();
  let payload: unknown = null;
  if (text) {
    try {
      payload = JSON.parse(text);
    } catch {
      payload = text;
    }
  }

  if (!response.ok) {
    const rawMessage = (payload as { message?: string | string[] } | null)?.message;
    const details = Array.isArray(rawMessage) ? rawMessage : rawMessage ? [rawMessage] : [];
    const message = details[0] ?? `Request failed with status ${response.status}`;
    throw new ApiError(response.status, message, details);
  }

  return payload as T;
}

function query(params: Record<string, string | number | boolean | undefined | null>): string {
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== null && value !== '') {
      search.set(key, String(value));
    }
  }
  const result = search.toString();
  return result ? `?${result}` : '';
}

export async function fetchBlob(path: string): Promise<Blob> {
  const token = getAccessToken();
  const response = await fetch(`${API_BASE}${path}`, {
    headers: token ? { Authorization: `Bearer ${token}` } : {},
  });
  if (!response.ok) {
    throw new ApiError(response.status, 'Unable to download the file');
  }
  return response.blob();
}

export async function downloadBlob(path: string, fileName: string): Promise<void> {
  const blob = await fetchBlob(path);
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = fileName;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}

export const api = {
  auth: {
    register: (body: { email: string; username: string; name?: string; password: string }) =>
      request<AuthResponse>('/auth/register', { body }),
    login: (body: { login: string; password: string }) => request<AuthResponse>('/auth/login', { body }),
    logout: (refreshToken: string) => request<{ success: boolean }>('/auth/logout', { body: { refreshToken } }),
    me: () => request<User>('/auth/me'),
    verifyEmail: (token: string) => request<{ verified: boolean }>('/auth/verify-email', { body: { token } }),
    resendVerification: () => request<{ sent: boolean }>('/auth/resend-verification', { body: {} }),
    forgotPassword: (email: string) =>
      request<{ sent: boolean }>('/auth/forgot-password', { body: { email } }),
    resetPassword: (body: { token: string; password: string }) =>
      request<{ reset: boolean }>('/auth/reset-password', { body }),
    changePassword: (body: { currentPassword: string; newPassword: string }) =>
      request<{ changed: boolean }>('/auth/change-password', { body }),
    githubUrl: () => `${API_BASE}/auth/github`,
  },
  users: {
    search: (q: string) => request<Array<{ id: string; username: string; name: string; avatarUrl: string | null }>>(
      `/users/search${query({ q })}`,
    ),
    updateProfile: (body: { name?: string; avatarUrl?: string }) => request<User>('/users/me', { method: 'PATCH', body }),
  },
  projects: {
    list: (params: {
      q?: string;
      sort?: string;
      order?: string;
      tag?: string;
      favorite?: boolean;
      scope?: string;
      page?: number;
      limit?: number;
    }) => request<ProjectListResponse>(`/projects${query(params)}`),
    create: (body: { name: string; description?: string; template?: TemplateId; tags?: string[]; color?: string }) =>
      request<ProjectDetail>('/projects', { body }),
    get: (id: string) => request<ProjectDetail>(`/projects/${id}`),
    update: (id: string, body: Partial<{ name: string; description: string; tags: string[]; color: string; compiler: string; mainFilePath: string }>) =>
      request<ProjectDetail>(`/projects/${id}`, { method: 'PATCH', body }),
    remove: (id: string) => request<{ deleted: boolean }>(`/projects/${id}`, { method: 'DELETE' }),
    duplicate: (id: string) => request<ProjectDetail>(`/projects/${id}/duplicate`, { method: 'POST', body: {} }),
    favorite: (id: string, value: boolean) => request<{ favorite: boolean }>(`/projects/${id}/favorite`, { body: { value } }),
    addMember: (id: string, body: { identifier: string; role?: string }) => request<Member>(`/projects/${id}/members`, { body }),
    updateMemberRole: (id: string, memberId: string, role: string) =>
      request<Member>(`/projects/${id}/members/${memberId}`, { method: 'PATCH', body: { role } }),
    removeMember: (id: string, memberId: string) =>
      request<{ removed: boolean }>(`/projects/${id}/members/${memberId}`, { method: 'DELETE' }),
    shareLink: (id: string, role: string) =>
      request<{ token: string; role: string }>(`/projects/${id}/share-link`, { body: { role } }),
    revokeShareLink: (id: string) => request<{ revoked: boolean }>(`/projects/${id}/share-link`, { method: 'DELETE' }),
    resolveShare: (token: string) => request<SharedProject>(`/share/${token}`, { retry: false }),
    joinShare: (token: string) => request<{ projectId: string; joined: boolean; role: string }>(`/share/${token}/join`, { body: {} }),
  },
  files: {
    tree: (projectId: string, q?: string) => request<FileNode[]>(`/projects/${projectId}/files${query({ q })}`),
    create: (projectId: string, body: { name: string; type: 'FILE' | 'FOLDER'; parentId?: string; content?: string }) =>
      request<FileContent>(`/projects/${projectId}/files`, { body }),
    get: (id: string) => request<FileContent>(`/files/${id}`),
    update: (id: string, body: { name?: string; parentId?: string | null; content?: string }) =>
      request<FileContent>(`/files/${id}`, { method: 'PATCH', body }),
    remove: (id: string) => request<{ deleted: boolean }>(`/files/${id}`, { method: 'DELETE' }),
    upload: (projectId: string, file: File, parentId?: string) => {
      const formData = new FormData();
      formData.append('file', file);
      if (parentId) {
        formData.append('parentId', parentId);
      }
      return request<FileContent>(`/projects/${projectId}/files/upload`, { formData });
    },
    versions: (id: string) => request<Version[]>(`/files/${id}/versions`),
    createVersion: (id: string, label?: string) =>
      request<Version>(`/files/${id}/versions`, { body: { label } }),
    getVersion: (id: string, versionId: string) =>
      request<{ id: string; content: string; label: string | null; createdAt: string; size: number }>(
        `/files/${id}/versions/${versionId}`,
      ),
    restoreVersion: (id: string, versionId: string) =>
      request<{ restored: boolean; content: string }>(`/files/${id}/versions/${versionId}/restore`, { body: {} }),
  },
  compile: {
    capabilities: () => request<Capabilities>('/compile/capabilities'),
    run: (projectId: string) => request<CompileResult>(`/projects/${projectId}/compile`, { method: 'POST', body: {} }),
    pdf: (projectId: string) => `/projects/${projectId}/pdf`,
  },
  notifications: {
    list: (params: { page?: number; limit?: number; unread?: boolean } = {}) =>
      request<NotificationsResponse>(`/notifications${query(params)}`),
    markRead: (id: string) => request<{ success: boolean }>(`/notifications/${id}/read`, { body: {} }),
    markAllRead: () => request<{ success: boolean }>('/notifications/read-all', { body: {} }),
  },
  integrations: {
    crossrefSearch: (q: string) => request<{ items: CrossrefWork[] }>(`/integrations/crossref/search${query({ q })}`),
    crossrefBibtex: (doi: string) => request<{ doi: string; bibtex: string }>(`/integrations/crossref/bibtex${query({ doi })}`),
    githubStatus: () => request<GithubStatus>('/integrations/github/status'),
    githubDisconnect: () => request<{ connected: boolean }>('/integrations/github/connection', { method: 'DELETE' }),
    githubExport: (body: { projectId: string; repository?: string; description?: string; private?: boolean }) =>
      request<{ url: string; repository: string; branch: string; files: number; commit: string }>(
        '/integrations/github/export',
        { body },
      ),
  },
};

export type ApiClient = typeof api;
export type { ProjectSummary, NotificationItem };
