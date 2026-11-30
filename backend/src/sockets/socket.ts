import http from 'node:http';
import { Server, Socket } from 'socket.io';
import { env } from '../config/env.js';
import { extractUserContext } from '../middlewares/auth.middleware.js';
import { Project } from '../models/index.js';
import { userRepository } from '../repositories/user.repository.js';
import { AuthenticatedUser } from '../types/auth.types.js';
import { verifyAccessToken } from '../utils/jwt.js';

let io: Server | null = null;
const onlineUserSockets = new Map<string, Set<string>>();

export const isUserOnline = (userId: string): boolean => {
  const sockets = onlineUserSockets.get(userId);
  return Boolean(sockets && sockets.size > 0);
};

const OBJECT_ID = /^[a-fA-F0-9]{24}$/;

/**
 * Room authorization hook for chat conversations. Registered by the chat
 * service at startup to avoid a circular import (chat service emits via this
 * module).
 */
type ConversationAuthorizer = (user: AuthenticatedUser, conversationId: string) => Promise<boolean>;
let conversationAuthorizer: ConversationAuthorizer | null = null;
export const registerConversationAuthorizer = (fn: ConversationAuthorizer) => {
  conversationAuthorizer = fn;
};

type ProjectAuthorizer = (user: AuthenticatedUser, projectId: string) => Promise<boolean>;
let projectAuthorizer: ProjectAuthorizer | null = null;
export const registerProjectAuthorizer = (fn: ProjectAuthorizer) => {
  projectAuthorizer = fn;
};

/** Reloads roles/permissions so revoked access takes effect on the next join. */
const loadUserContext = async (userId: string): Promise<AuthenticatedUser | null> => {
  const userDoc = await userRepository.findByIdWithRoles(userId);
  if (!userDoc || !userDoc.isActive) return null;
  return extractUserContext(userDoc);
};

type Ack = (response: { ok: boolean; error?: string }) => void;
const safeAck = (ack: unknown): Ack =>
  typeof ack === 'function' ? (ack as Ack) : () => undefined;

export const initSocketServer = (httpServer: http.Server): Server => {
  io = new Server(httpServer, {
    cors: {
      origin: env.corsOrigin,
      credentials: true,
    },
  });

  io.use(async (socket: Socket, next) => {
    try {
      const token =
        (socket.handshake.auth?.token as string | undefined) ||
        socket.handshake.headers.authorization?.replace('Bearer ', '');

      if (!token) {
        next(new Error('Authentication required'));
        return;
      }

      const payload = verifyAccessToken(token);
      const user = await userRepository.findById(payload.sub);
      if (!user || !user.isActive) {
        next(new Error('User inactive or not found'));
        return;
      }

      socket.data.userId = String(user._id);
      next();
    } catch {
      next(new Error('Invalid or expired socket token'));
    }
  });

  io.on('connection', (socket: Socket) => {
    const userId = socket.data.userId as string;
    let userSockets = onlineUserSockets.get(userId);
    if (!userSockets) {
      userSockets = new Set();
      onlineUserSockets.set(userId, userSockets);
    }
    userSockets.add(socket.id);

    socket.on('disconnect', () => {
      const set = onlineUserSockets.get(userId);
      if (set) {
        set.delete(socket.id);
        if (set.size === 0) onlineUserSockets.delete(userId);
      }
    });

    // Each user receives their own notifications in a private room.
    void socket.join(`user:${userId}`);

    socket.on('project:join', async (projectId: unknown, ack?: unknown) => {
      const reply = safeAck(ack);
      if (typeof projectId !== 'string' || !OBJECT_ID.test(projectId)) {
        reply({ ok: false, error: 'Invalid project id' });
        return;
      }
      try {
        const user = await loadUserContext(userId);
        const project = await Project.exists({ _id: projectId });
        const allowed =
          Boolean(user && project) && projectAuthorizer
            ? await projectAuthorizer(user!, projectId)
            : false;
        if (!allowed) {
          reply({ ok: false, error: 'Not authorized for this project' });
          return;
        }
        await socket.join(`project:${projectId}`);
        reply({ ok: true });
      } catch {
        reply({ ok: false, error: 'Unable to join project' });
      }
    });

    socket.on('project:leave', (projectId: unknown) => {
      if (typeof projectId === 'string') {
        void socket.leave(`project:${projectId}`);
      }
    });

    socket.on('chat:join', async (conversationId: unknown, ack?: unknown) => {
      const reply = safeAck(ack);
      if (typeof conversationId !== 'string' || !OBJECT_ID.test(conversationId)) {
        reply({ ok: false, error: 'Invalid conversation id' });
        return;
      }
      try {
        const user = await loadUserContext(userId);
        const allowed =
          user && conversationAuthorizer
            ? await conversationAuthorizer(user, conversationId)
            : false;
        if (!allowed) {
          reply({ ok: false, error: 'Not authorized for this conversation' });
          return;
        }
        await socket.join(`conversation:${conversationId}`);
        reply({ ok: true });
      } catch {
        reply({ ok: false, error: 'Unable to join conversation' });
      }
    });

    socket.on('chat:leave', (conversationId: unknown) => {
      if (typeof conversationId === 'string') {
        void socket.leave(`conversation:${conversationId}`);
      }
    });
  });

  console.log('[Socket.IO] Real-time server initialized.');
  return io;
};

export const emitToUser = (userId: string, event: string, payload: unknown): void => {
  io?.to(`user:${userId}`).emit(event, payload);
};

export const emitToUsers = (userIds: string[], event: string, payload: unknown): void => {
  if (!io || userIds.length === 0) return;
  io.to(userIds.map((id) => `user:${id}`)).emit(event, payload);
};

export const emitToProject = (
  projectId: string,
  event: string,
  payload: unknown
): void => {
  io?.to(`project:${projectId}`).emit(event, payload);
};

export const emitToConversation = (
  conversationId: string,
  event: string,
  payload: unknown
): void => {
  io?.to(`conversation:${conversationId}`).emit(event, payload);
};

export const removeUserFromConversationRoom = (
  userId: string,
  conversationId: string
): void => {
  io?.in(`user:${userId}`).socketsLeave(`conversation:${conversationId}`);
};

export const closeSocketServer = async (): Promise<void> => {
  if (!io) return;
  await new Promise<void>((resolve) => {
    io?.close(() => resolve());
  });
  io = null;
  console.log('[Socket.IO] Server closed gracefully.');
};
