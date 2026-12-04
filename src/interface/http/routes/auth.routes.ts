import { FastifyInstance } from 'fastify';
import { AuthController } from '../controllers/auth.controller';
import { requireAuth } from '../guards/auth.guard';

/**
 * Đăng ký các tuyến đường Xác thực (/api/v1/auth/*)
 * @ears .sdd/features/user-auth/SPEC.md#REQ-AUTH-001..014
 */
export function registerAuthRoutes(fastify: FastifyInstance, controller: AuthController) {
  fastify.post('/api/v1/auth/register', controller.register);
  fastify.post('/api/v1/auth/login', controller.loginWorker);
  fastify.post('/api/v1/auth/admin/login', controller.loginAdmin);
  fastify.post('/api/v1/auth/logout', controller.logout);
  fastify.get('/api/v1/auth/me', { preHandler: [requireAuth] }, controller.me);
}
