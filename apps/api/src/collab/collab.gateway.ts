import { Logger, OnModuleDestroy } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import {
  OnGatewayConnection,
  OnGatewayDisconnect,
  SubscribeMessage,
  WebSocketGateway,
  WebSocketServer,
} from '@nestjs/websockets';
import { Server, Socket } from 'socket.io';
import { Awareness, applyAwarenessUpdate, encodeAwarenessUpdate, removeAwarenessStates } from 'y-protocols/awareness';
import * as Y from 'yjs';
import { colorFor } from '../common/utils/colors';
import { PrismaService } from '../prisma/prisma.service';
import { FileVersionsService } from '../versions/versions.service';

interface SocketUser {
  id: string;
  username: string;
  name: string;
  avatarUrl: string | null;
  color: string;
}

interface DocSession {
  fileId: string;
  projectId: string;
  doc: Y.Doc;
  text: Y.Text;
  awareness: Awareness;
  sockets: Set<string>;
  owners: Map<number, string>;
  saveTimer: NodeJS.Timeout | null;
  lastSnapshotAt: number;
  dirty: boolean;
}

const AUTOSAVE_DELAY_MS = 1200;
const SNAPSHOT_INTERVAL_MS = 10 * 60 * 1000;
const MAX_DOCUMENT_SIZE = 2_000_000;

function toBytes(value: unknown): Uint8Array {
  if (value instanceof Uint8Array) {
    return value;
  }
  if (value instanceof ArrayBuffer) {
    return new Uint8Array(value);
  }
  if (Array.isArray(value)) {
    return new Uint8Array(value);
  }
  if (value && typeof value === 'object' && 'data' in value) {
    const data = (value as { data: unknown }).data;
    if (data instanceof Uint8Array) {
      return data;
    }
  }
  return new Uint8Array();
}

@WebSocketGateway({
  cors: { origin: true, credentials: true },
  maxHttpBufferSize: 4 * 1024 * 1024,
})
export class CollabGateway implements OnGatewayConnection, OnGatewayDisconnect, OnModuleDestroy {
  @WebSocketServer()
  server!: Server;

  private readonly logger = new Logger(CollabGateway.name);
  private readonly docs = new Map<string, DocSession>();
  private readonly pendingDocs = new Map<string, Promise<DocSession | null>>();
  private readonly presence = new Map<string, Map<string, SocketUser>>();
  private readonly socketProjects = new Map<string, Set<string>>();

  constructor(
    private readonly prisma: PrismaService,
    private readonly jwt: JwtService,
    private readonly config: ConfigService,
    private readonly versions: FileVersionsService,
  ) {}

  async handleConnection(client: Socket): Promise<void> {
    try {
      const authToken = (client.handshake.auth?.token as string | undefined) ?? '';
      const headerToken = (client.handshake.headers.authorization ?? '').replace(/^Bearer\s+/i, '');
      const token = authToken || headerToken;
      const payload = await this.jwt.verifyAsync<{
        sub: string;
        username: string;
        name: string;
        avatarUrl?: string | null;
      }>(token);

      const user: SocketUser = {
        id: payload.sub,
        username: payload.username,
        name: payload.name,
        avatarUrl: payload.avatarUrl ?? null,
        color: colorFor(payload.sub),
      };
      client.data.user = user;
      await client.join(`user:${user.id}`);
      this.logger.debug(`Socket ${client.id} connected as ${user.username}`);
    } catch {
      client.emit('collab:error', { message: 'Unauthorized' });
      client.disconnect(true);
    }
  }

  async handleDisconnect(client: Socket): Promise<void> {
    const projects = this.socketProjects.get(client.id);
    if (projects) {
      for (const projectId of projects) {
        this.removePresence(projectId, client.id);
      }
      this.socketProjects.delete(client.id);
    }

    for (const session of [...this.docs.values()]) {
      if (!session.sockets.has(client.id)) {
        continue;
      }
      session.sockets.delete(client.id);
      const removedClients: number[] = [];
      for (const [clientId, socketId] of session.owners.entries()) {
        if (socketId === client.id) {
          removedClients.push(clientId);
          session.owners.delete(clientId);
        }
      }
      if (removedClients.length > 0) {
        removeAwarenessStates(session.awareness, removedClients, 'disconnect');
        const update = encodeAwarenessUpdate(session.awareness, removedClients);
        this.server.to(this.fileRoom(session.fileId)).emit('doc:awareness', {
          fileId: session.fileId,
          update,
        });
      }
      if (session.sockets.size === 0) {
        await this.destroySession(session.fileId);
      }
    }
  }

  async onModuleDestroy(): Promise<void> {
    for (const fileId of [...this.docs.keys()]) {
      await this.destroySession(fileId);
    }
  }

  @SubscribeMessage('project:join')
  async joinProject(client: Socket, payload: { projectId?: string }): Promise<void> {
    const user = client.data.user as SocketUser | undefined;
    if (!user || !payload?.projectId) {
      return;
    }

    const membership = await this.membership(payload.projectId, user.id);
    if (!membership) {
      client.emit('collab:error', { message: 'You do not have access to this project' });
      return;
    }

    await client.join(this.projectRoom(payload.projectId));
    this.addPresence(payload.projectId, client.id, user);
    client.emit('project:joined', {
      projectId: payload.projectId,
      role: membership.role,
      users: this.presenceList(payload.projectId),
    });
  }

  @SubscribeMessage('project:leave')
  async leaveProject(client: Socket, payload: { projectId?: string }): Promise<void> {
    if (!payload?.projectId) {
      return;
    }
    await client.leave(this.projectRoom(payload.projectId));
    this.removePresence(payload.projectId, client.id);
    this.socketProjects.get(client.id)?.delete(payload.projectId);
  }

  @SubscribeMessage('doc:open')
  async openDocument(client: Socket, payload: { fileId?: string }): Promise<void> {
    const user = client.data.user as SocketUser | undefined;
    if (!user || !payload?.fileId) {
      return;
    }

    const file = await this.prisma.file.findUnique({
      where: { id: payload.fileId },
      select: { id: true, projectId: true, type: true },
    });
    if (!file || file.type !== 'FILE') {
      client.emit('collab:error', { message: 'File not found' });
      return;
    }

    const membership = await this.membership(file.projectId, user.id);
    if (!membership) {
      client.emit('collab:error', { message: 'You do not have access to this file' });
      return;
    }

    const session = await this.getSession(file.id);
    if (!session) {
      return;
    }

    await client.join(this.fileRoom(file.id));
    session.sockets.add(client.id);
    client.emit('doc:state', { fileId: file.id, update: Y.encodeStateAsUpdate(session.doc) });

    const clientIds = [...session.awareness.getStates().keys()];
    if (clientIds.length > 0) {
      client.emit('doc:awareness', {
        fileId: file.id,
        update: encodeAwarenessUpdate(session.awareness, clientIds),
      });
    }
  }

  @SubscribeMessage('doc:update')
  onDocumentUpdate(client: Socket, payload: { fileId?: string; update?: unknown }): void {
    const user = client.data.user as SocketUser | undefined;
    if (!user || !payload?.fileId) {
      return;
    }
    const session = this.docs.get(payload.fileId);
    if (!session || !session.sockets.has(client.id)) {
      return;
    }

    const update = toBytes(payload.update);
    if (update.length === 0) {
      return;
    }

    if (session.text.length + update.length > MAX_DOCUMENT_SIZE) {
      client.emit('collab:error', { message: 'Document is too large' });
      return;
    }

    Y.applyUpdate(session.doc, update, client.id);
  }

  @SubscribeMessage('doc:awareness')
  onAwarenessUpdate(client: Socket, payload: { fileId?: string; update?: unknown }): void {
    const session = payload?.fileId ? this.docs.get(payload.fileId) : undefined;
    if (!session || !session.sockets.has(client.id)) {
      return;
    }

    const update = toBytes(payload.update);
    if (update.length === 0) {
      return;
    }

    const known = new Set(session.awareness.getStates().keys());
    applyAwarenessUpdate(session.awareness, update, client.id);
    for (const clientId of session.awareness.getStates().keys()) {
      if (!known.has(clientId)) {
        session.owners.set(clientId, client.id);
      }
    }

    client.to(this.fileRoom(session.fileId)).emit('doc:awareness', {
      fileId: session.fileId,
      update,
    });
  }

  @SubscribeMessage('doc:close')
  async closeDocument(client: Socket, payload: { fileId?: string }): Promise<void> {
    if (!payload?.fileId) {
      return;
    }
    await client.leave(this.fileRoom(payload.fileId));
    const session = this.docs.get(payload.fileId);
    if (!session) {
      return;
    }
    session.sockets.delete(client.id);
    if (session.sockets.size === 0) {
      await this.destroySession(payload.fileId);
    }
  }

  async applyExternalContent(fileId: string, content: string): Promise<void> {
    const session = this.docs.get(fileId);
    if (!session) {
      await this.prisma.file.update({
        where: { id: fileId },
        data: { content, size: Buffer.byteLength(content, 'utf8') },
      });
      return;
    }

    session.doc.transact(() => {
      session.text.delete(0, session.text.length);
      session.text.insert(0, content);
    }, 'external');
    session.dirty = true;
    await this.persist(session);
  }

  async replaceFileContent(fileId: string, content: string, userId: string, label: string): Promise<void> {
    await this.applyExternalContent(fileId, content);
    await this.versions.create(fileId, content, userId, label);
  }

  emitProjectEvent(projectId: string, type: string, payload: Record<string, unknown> = {}, actorId?: string): void {
    this.server.to(this.projectRoom(projectId)).emit('project:event', {
      type,
      payload,
      actorId: actorId ?? null,
      at: new Date().toISOString(),
    });
  }

  pushNotification(userId: string, notification: unknown): void {
    this.server.to(`user:${userId}`).emit('notification', notification);
  }

  notifyProjectDeleted(projectId: string): void {
    this.server.to(this.projectRoom(projectId)).emit('project:deleted', { projectId });
    this.presence.delete(projectId);
  }

  private async getSession(fileId: string): Promise<DocSession | null> {
    const existing = this.docs.get(fileId);
    if (existing) {
      return existing;
    }

    const pending = this.pendingDocs.get(fileId);
    if (pending) {
      return pending;
    }

    const promise = this.createSession(fileId).finally(() => this.pendingDocs.delete(fileId));
    this.pendingDocs.set(fileId, promise);
    return promise;
  }

  private async createSession(fileId: string): Promise<DocSession | null> {
    const file = await this.prisma.file.findUnique({
      where: { id: fileId },
      select: { id: true, projectId: true, content: true, type: true },
    });
    if (!file || file.type !== 'FILE') {
      return null;
    }

    const doc = new Y.Doc();
    const text = doc.getText('content');
    if (file.content) {
      doc.transact(() => text.insert(0, file.content ?? ''), 'initial');
    }

    const awareness = new Awareness(doc);
    awareness.setLocalState(null);

    const session: DocSession = {
      fileId: file.id,
      projectId: file.projectId,
      doc,
      text,
      awareness,
      sockets: new Set(),
      owners: new Map(),
      saveTimer: null,
      lastSnapshotAt: Date.now(),
      dirty: false,
    };

    doc.on('update', (update: Uint8Array, origin: unknown) => {
      if (origin === 'initial') {
        return;
      }
      const room = this.fileRoom(file.id);
      const socket = typeof origin === 'string' ? this.server.sockets.sockets.get(origin) : undefined;
      if (socket) {
        socket.to(room).emit('doc:update', { fileId: file.id, update });
      } else {
        this.server.to(room).emit('doc:update', { fileId: file.id, update });
      }
      this.scheduleSave(session);
    });

    this.docs.set(file.id, session);
    return session;
  }

  private scheduleSave(session: DocSession): void {
    session.dirty = true;
    if (session.saveTimer) {
      return;
    }
    session.saveTimer = setTimeout(() => {
      session.saveTimer = null;
      void this.persist(session);
    }, AUTOSAVE_DELAY_MS);
  }

  private async persist(session: DocSession): Promise<void> {
    if (!session.dirty) {
      return;
    }
    session.dirty = false;
    const content = session.text.toString();

    try {
      await this.prisma.file.update({
        where: { id: session.fileId },
        data: { content, size: Buffer.byteLength(content, 'utf8') },
      });
      await this.prisma.project.update({
        where: { id: session.projectId },
        data: { lastActivityAt: new Date() },
      });
      this.server.to(this.fileRoom(session.fileId)).emit('doc:saved', {
        fileId: session.fileId,
        savedAt: new Date().toISOString(),
      });

      if (content.trim() && Date.now() - session.lastSnapshotAt > SNAPSHOT_INTERVAL_MS) {
        session.lastSnapshotAt = Date.now();
        await this.versions.create(session.fileId, content, null, 'Autosave');
      }
    } catch (error) {
      session.dirty = true;
      this.logger.error(`Failed to persist file ${session.fileId}: ${(error as Error).message}`);
    }
  }

  private async destroySession(fileId: string): Promise<void> {
    const session = this.docs.get(fileId);
    if (!session) {
      return;
    }
    this.docs.delete(fileId);
    if (session.saveTimer) {
      clearTimeout(session.saveTimer);
      session.saveTimer = null;
    }
    session.dirty = true;
    await this.persist(session);
    session.awareness.destroy();
    session.doc.destroy();
  }

  private addPresence(projectId: string, socketId: string, user: SocketUser): void {
    let users = this.presence.get(projectId);
    if (!users) {
      users = new Map();
      this.presence.set(projectId, users);
    }
    users.set(socketId, user);

    let projects = this.socketProjects.get(socketId);
    if (!projects) {
      projects = new Set();
      this.socketProjects.set(socketId, projects);
    }
    projects.add(projectId);
    this.broadcastPresence(projectId);
  }

  private removePresence(projectId: string, socketId: string): void {
    const users = this.presence.get(projectId);
    if (!users || !users.has(socketId)) {
      return;
    }
    users.delete(socketId);
    if (users.size === 0) {
      this.presence.delete(projectId);
    }
    this.broadcastPresence(projectId);
  }

  private presenceList(projectId: string): SocketUser[] {
    const users = this.presence.get(projectId);
    if (!users) {
      return [];
    }
    const unique = new Map<string, SocketUser>();
    for (const user of users.values()) {
      if (!unique.has(user.id)) {
        unique.set(user.id, user);
      }
    }
    return [...unique.values()];
  }

  private broadcastPresence(projectId: string): void {
    this.server.to(this.projectRoom(projectId)).emit('presence:update', {
      projectId,
      users: this.presenceList(projectId),
    });
  }

  private async membership(projectId: string, userId: string) {
    return this.prisma.projectMember.findUnique({
      where: { projectId_userId: { projectId, userId } },
      select: { role: true },
    });
  }

  private projectRoom(projectId: string): string {
    return `project:${projectId}`;
  }

  private fileRoom(fileId: string): string {
    return `file:${fileId}`;
  }
}
