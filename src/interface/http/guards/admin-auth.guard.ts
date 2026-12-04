import { FastifyReply, FastifyRequest } from 'fastify';
import { requireAdminSession, requireAuth } from './auth.guard';

declare module 'fastify' {
  interface FastifyRequest {
    user?: {
      id: string;
      role: string;
    };
  }
}

/**
 * Xác thực phiên người dùng thật (đã thay thế hoàn toàn cơ chế giả lập header cũ)
 * @ears .sdd/features/user-auth/SPEC.md#REQ-AUTH-015
 */
export async function authenticateUser(
  request: FastifyRequest,
  reply: FastifyReply
): Promise<void> {
  await requireAuth(request, reply);
}

/**
 * Guard bảo vệ endpoint dành riêng cho Quản trị viên (ADMIN) bằng phiên JWT/Cookie thật
 * @ears .sdd/features/user-auth/SPEC.md#REQ-AUTH-016
 * @ears .sdd/features/user-auth/SPEC.md#REQ-AUTH-017
 */
export async function requireAdminAuth(
  request: FastifyRequest,
  reply: FastifyReply
): Promise<void> {
  await requireAdminSession(request, reply);
}
