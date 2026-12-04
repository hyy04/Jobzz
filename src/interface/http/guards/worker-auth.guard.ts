import { FastifyReply, FastifyRequest } from 'fastify';
import { requireWorkerSession } from './auth.guard';

/**
 * Guard bảo vệ endpoint dành riêng cho Người làm (WORKER) bằng phiên JWT/Cookie thật
 * @ears .sdd/features/user-auth/SPEC.md#REQ-AUTH-016
 * @ears .sdd/features/user-auth/SPEC.md#REQ-AUTH-017
 */
export async function requireWorkerAuth(
  request: FastifyRequest,
  reply: FastifyReply
): Promise<void> {
  await requireWorkerSession(request, reply);
}
