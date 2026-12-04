import { FastifyInstance } from 'fastify';
import { DbHealthChecker } from '../../../infra/database/db-health.adapter';
import { StorageMode } from '../../../infra/config/runtime-config';

export interface HealthRouteDeps {
  environment: string;
  storageMode: StorageMode;
  checkDbHealth: DbHealthChecker;
}

/**
 * Endpoint công khai GET /health kiểm tra sức khỏe thực tế của DB và chế độ lưu trữ
 * @ears .sdd/features/production-readiness/SPEC.md#REQ-PROD-010
 * @ears .sdd/features/production-readiness/SPEC.md#REQ-PROD-011
 * @ears .sdd/features/production-readiness/SPEC.md#REQ-PROD-012
 */
export function registerHealthRoute(app: FastifyInstance, deps: HealthRouteDeps): void {
  app.get('/health', async (_request, reply) => {
    const database = await deps.checkDbHealth();
    const isHealthy = database.status !== 'disconnected';

    return reply.status(isHealthy ? 200 : 503).send({
      status: isHealthy ? 'UP' : 'DEGRADED',
      service: 'Jobzz Bounty Task Platform',
      timestamp: new Date().toISOString(),
      environment: deps.environment,
      database,
      storage: {
        mode: deps.storageMode,
      },
    });
  });
}
