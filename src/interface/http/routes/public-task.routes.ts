import { FastifyInstance } from 'fastify';
import { PublicTaskController } from '../controllers/public-task.controller';
import { optionalAuth } from '../guards/auth.guard';

/**
 * Đăng ký các tuyến đường xem và duyệt nhiệm vụ công khai (gắn optionalAuth cho REQ-AUTH-018)
 * @ears .sdd/features/browse-and-claim-task/SPEC.md#REQ-BCT-001..008
 * @ears .sdd/features/user-auth/SPEC.md#REQ-AUTH-018
 */
export function registerPublicTaskRoutes(fastify: FastifyInstance, controller: PublicTaskController) {
  fastify.get('/api/v1/public/tasks', { preHandler: [optionalAuth] }, controller.browse);
  fastify.get('/api/v1/public/tasks/:id', { preHandler: [optionalAuth] }, controller.getDetails);
}
