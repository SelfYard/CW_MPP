import { Awareness, applyAwarenessUpdate, encodeAwarenessUpdate } from 'y-protocols/awareness';
import type { Socket } from 'socket.io-client';
import * as Y from 'yjs';

export interface CollabUser {
  id: string;
  name: string;
  color: string;
}

type Listener = (...args: unknown[]) => void;

export class CollabSession {
  readonly doc = new Y.Doc();
  readonly awareness: Awareness;
  readonly fileId: string;
  private readonly socket: Socket;
  private readonly listeners: Array<{ event: string; handler: Listener }> = [];
  private readyResolve: (() => void) | null = null;
  private readyPromise: Promise<void>;
  ready = false;

  constructor(socket: Socket, fileId: string, user: CollabUser) {
    this.socket = socket;
    this.fileId = fileId;
    this.awareness = new Awareness(this.doc);
    this.awareness.setLocalStateField('user', {
      id: user.id,
      name: user.name,
      color: user.color,
      colorLight: `${user.color}33`,
    });

    this.readyPromise = new Promise((resolve) => {
      this.readyResolve = resolve;
    });

    this.doc.on('update', (update: Uint8Array, origin: unknown) => {
      if (origin === 'remote') {
        return;
      }
      this.socket.emit('doc:update', { fileId: this.fileId, update });
    });

    this.awareness.on(
      'update',
      ({ added, updated, removed }: { added: number[]; updated: number[]; removed: number[] }, origin: unknown) => {
        if (origin === 'remote') {
          return;
        }
        const changed = [...added, ...updated, ...removed];
        if (changed.length === 0) {
          return;
        }
        this.socket.emit('doc:awareness', {
          fileId: this.fileId,
          update: encodeAwarenessUpdate(this.awareness, changed),
        });
      },
    );

    this.bind('doc:state', (payload) => {
      const data = payload as { fileId: string; update: Uint8Array };
      if (data.fileId !== this.fileId) {
        return;
      }
      Y.applyUpdate(this.doc, new Uint8Array(data.update), 'remote');
      this.ready = true;
      this.readyResolve?.();
    });

    this.bind('doc:update', (payload) => {
      const data = payload as { fileId: string; update: Uint8Array };
      if (data.fileId !== this.fileId) {
        return;
      }
      Y.applyUpdate(this.doc, new Uint8Array(data.update), 'remote');
    });

    this.bind('doc:awareness', (payload) => {
      const data = payload as { fileId: string; update: Uint8Array };
      if (data.fileId !== this.fileId) {
        return;
      }
      applyAwarenessUpdate(this.awareness, new Uint8Array(data.update), 'remote');
    });

    this.bind('connect', () => {
      this.socket.emit('doc:open', { fileId: this.fileId });
      if (this.ready) {
        this.socket.emit('doc:update', { fileId: this.fileId, update: Y.encodeStateAsUpdate(this.doc) });
      }
    });
  }

  start(): void {
    this.socket.emit('doc:open', { fileId: this.fileId });
  }

  whenReady(): Promise<void> {
    return this.readyPromise;
  }

  destroy(): void {
    this.socket.emit('doc:close', { fileId: this.fileId });
    for (const listener of this.listeners) {
      this.socket.off(listener.event, listener.handler);
    }
    this.awareness.destroy();
    this.doc.destroy();
  }

  private bind(event: string, handler: Listener): void {
    this.socket.on(event, handler);
    this.listeners.push({ event, handler });
  }
}
