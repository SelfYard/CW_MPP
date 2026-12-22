export type Role = 'OWNER' | 'EDITOR' | 'VIEWER';
export type TemplateId = 'blank' | 'article' | 'thesis' | 'beamer';

export interface PublicUser {
  id: string;
  username: string;
  name: string;
  avatarUrl: string | null;
}

export interface User extends PublicUser {
  email: string;
  emailVerified: boolean;
  githubConnected: boolean;
  createdAt: string;
  stats?: { projects: number; owned: number };
}

export interface AuthResponse {
  user: User;
  accessToken: string;
  refreshToken: string;
  expiresIn: number;
}

export interface Member {
  id: string;
  role: Role;
  user: PublicUser;
  joinedAt: string;
}

export interface FileNode {
  id: string;
  name: string;
  type: 'FILE' | 'FOLDER';
  parentId: string | null;
  size: number;
  mimeType: string | null;
  updatedAt: string;
  children: FileNode[];
}

export interface ProjectSummary {
  id: string;
  name: string;
  description: string | null;
  color: string;
  tags: string[];
  compiler: string;
  mainFilePath: string;
  createdAt: string;
  updatedAt: string;
  lastActivityAt: string;
  role: Role;
  favorite: boolean;
  owner: PublicUser;
  members: Member[];
  filesCount: number;
}

export interface ProjectDetail extends ProjectSummary {
  files: FileNode[];
  permissions: { canEdit: boolean; canManage: boolean };
  share: { enabled: boolean; token: string | null; role: Role };
}

export interface ProjectListResponse {
  items: ProjectSummary[];
  total: number;
  page: number;
  pages: number;
}

export interface FileContent {
  id: string;
  projectId: string;
  parentId: string | null;
  name: string;
  type: 'FILE' | 'FOLDER';
  content: string | null;
  size: number;
  mimeType: string | null;
  updatedAt: string;
  createdAt: string;
  downloadUrl: string | null;
}

export interface Version {
  id: string;
  label: string | null;
  size: number;
  createdAt: string;
  createdBy: PublicUser | null;
}

export interface CompileError {
  file: string;
  line: number | null;
  message: string;
}

export interface CompileResult {
  ok: boolean;
  summary: string;
  pdfUrl: string | null;
  mainFile: string;
  durationMs: number;
  errors: CompileError[];
  warnings: number;
  log: string;
}

export interface Capabilities {
  available: boolean;
  version: string | null;
  checkedAt: number;
}

export interface NotificationItem {
  id: string;
  type: 'PROJECT_INVITE' | 'MEMBER_JOINED' | 'ROLE_CHANGED' | 'VERSION_RESTORED' | 'SYSTEM';
  title: string;
  body: string | null;
  link: string | null;
  readAt: string | null;
  createdAt: string;
  actor: PublicUser | null;
}

export interface NotificationsResponse {
  items: NotificationItem[];
  total: number;
  page: number;
  pages: number;
  unreadCount: number;
}

export interface PresenceUser extends PublicUser {
  color: string;
}

export interface CrossrefWork {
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

export interface SharedProject {
  projectId: string;
  name: string;
  description: string | null;
  color: string;
  owner: PublicUser;
  filesCount: number;
  role: Role;
  updatedAt: string;
}

export interface GithubStatus {
  configured: boolean;
  connected: boolean;
  login: string | null;
}
