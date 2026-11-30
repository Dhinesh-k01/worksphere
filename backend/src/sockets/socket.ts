import http from 'node:http';
import { Server, Socket } from 'socket.io';
import { env } from '../config/env.js';
import { projectRepository } from '../repositories/project.repository.js';
import { userRepository } from '../repositories/user.repository.js';
import { verifyAccessToken } from '../utils/jwt.js';

let io: Server | null = null;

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
    void socket.join(`user:${userId}`);

    socket.on('project:join', async (projectId: string) => {
      if (typeof projectId !== 'string' || !/^[a-fA-F0-9]{24}$/.test(projectId)) {
        return;
      }
      const exists = await projectRepository.exists({ _id: projectId as never });
      if (exists) {
        void socket.join(`project:${projectId}`);
      }
    });

    socket.on('project:leave', (projectId: string) => {
      if (typeof projectId === 'string') {
        void socket.leave(`project:${projectId}`);
      }
    });
  });

  console.log('[Socket.IO] Real-time server initialized.');
  return io;
};

export const emitToUser = (userId: string, event: string, payload: unknown): void => {
  io?.to(`user:${userId}`).emit(event, payload);
};

export const emitToProject = (
  projectId: string,
  event: string,
  payload: unknown
): void => {
  io?.to(`project:${projectId}`).emit(event, payload);
};

export const closeSocketServer = async (): Promise<void> => {
  if (!io) return;
  await new Promise<void>((resolve) => {
    io?.close(() => resolve());
  });
  io = null;
  console.log('[Socket.IO] Server closed gracefully.');
};
