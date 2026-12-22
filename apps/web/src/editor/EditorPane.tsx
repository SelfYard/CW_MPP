import { useEffect, useRef, useState } from 'react';
import { Compartment, EditorState } from '@codemirror/state';
import { EditorView, keymap } from '@codemirror/view';
import type { Socket } from 'socket.io-client';
import * as Y from 'yjs';
import { yCollab, yUndoManagerKeymap } from 'y-codemirror.next';
import { CollabSession } from '../lib/collab';
import { editorBaseExtensions, readOnlyExtensions } from '../lib/editor';
import type { User } from '../lib/types';
import { avatarColor, cn } from '../lib/utils';
import { Spinner } from '../components/ui';

export interface EditorHandle {
  goToLine: (line: number) => void;
  focus: () => void;
}

interface CursorPosition {
  line: number;
  column: number;
}

export function EditorPane({
  fileId,
  fileName,
  user,
  socket,
  readOnly,
  onReady,
  onStatusChange,
  onCursorChange,
}: {
  fileId: string;
  fileName: string;
  user: User;
  socket: Socket;
  readOnly: boolean;
  onReady?: (handle: EditorHandle | null) => void;
  onStatusChange?: (status: 'connecting' | 'live' | 'offline') => void;
  onCursorChange?: (position: CursorPosition) => void;
}) {
  const hostRef = useRef<HTMLDivElement | null>(null);
  const viewRef = useRef<EditorView | null>(null);
  const readOnlyCompartment = useRef<Compartment | null>(null);
  const callbacks = useRef({ onReady, onStatusChange, onCursorChange });
  const [status, setStatus] = useState<'connecting' | 'live' | 'offline'>('connecting');

  useEffect(() => {
    callbacks.current = { onReady, onStatusChange, onCursorChange };
  }, [onReady, onStatusChange, onCursorChange]);

  useEffect(() => {
    const host = hostRef.current;
    if (!host) {
      return;
    }

    setStatus('connecting');
    callbacks.current.onStatusChange?.('connecting');

    const collab = new CollabSession(socket, fileId, {
      id: user.id,
      name: user.name,
      color: avatarColor(user.id),
    });
    const ytext = collab.doc.getText('content');
    const undoManager = new Y.UndoManager(ytext);
    const compartment = new Compartment();
    readOnlyCompartment.current = compartment;

    const view = new EditorView({
      state: EditorState.create({
        doc: '',
        extensions: [
          ...editorBaseExtensions(fileName),
          compartment.of(readOnlyExtensions(readOnly)),
          yCollab(ytext, collab.awareness, { undoManager }),
          keymap.of(yUndoManagerKeymap),
          EditorView.updateListener.of((update) => {
            if (!update.selectionSet && !update.docChanged) {
              return;
            }
            const head = update.state.selection.main.head;
            const line = update.state.doc.lineAt(head);
            callbacks.current.onCursorChange?.({ line: line.number, column: head - line.from + 1 });
          }),
        ],
      }),
      parent: host,
    });

    viewRef.current = view;
    callbacks.current.onCursorChange?.({ line: 1, column: 1 });
    callbacks.current.onReady?.({
      goToLine: (line: number) => {
        const total = view.state.doc.lines;
        const target = Math.min(Math.max(line, 1), total);
        const info = view.state.doc.line(target);
        view.dispatch({
          selection: { anchor: info.from },
          effects: EditorView.scrollIntoView(info.from, { y: 'center' }),
        });
        view.focus();
      },
      focus: () => view.focus(),
    });
    view.focus();

    collab.start();
    let active = true;
    void collab.whenReady().then(() => {
      if (!active) {
        return;
      }
      setStatus('live');
      callbacks.current.onStatusChange?.('live');
    });

    return () => {
      active = false;
      callbacks.current.onReady?.(null);
      view.destroy();
      undoManager.destroy();
      collab.destroy();
      viewRef.current = null;
      readOnlyCompartment.current = null;
    };
  }, [fileId, socket, user.id, user.name]);

  useEffect(() => {
    const view = viewRef.current;
    const compartment = readOnlyCompartment.current;
    if (!view || !compartment) {
      return;
    }
    view.dispatch({ effects: compartment.reconfigure(readOnlyExtensions(readOnly)) });
  }, [readOnly]);

  return (
    <div className="relative h-full w-full">
      <div ref={hostRef} className="h-full w-full" />
      {status === 'connecting' ? (
        <div className="pointer-events-none absolute inset-0 flex items-center justify-center bg-ink-950/40 backdrop-blur-[1px]">
          <div className="flex items-center gap-2 rounded-full border border-white/10 bg-ink-900/90 px-4 py-2 text-xs text-ink-300">
            <Spinner /> Synchronizing document...
          </div>
        </div>
      ) : null}
      {readOnly ? (
        <div
          className={cn(
            'pointer-events-none absolute right-4 top-3 rounded-full border border-amber-400/20 bg-amber-400/10 px-2.5 py-1 text-[10px] uppercase tracking-wide text-amber-200',
          )}
        >
          Read only
        </div>
      ) : null}
    </div>
  );
}
