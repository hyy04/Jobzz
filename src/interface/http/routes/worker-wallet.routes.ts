import { FastifyInstance } from 'fastify';
import { WorkerWalletController } from '../controllers/worker-wallet.controller';
import { requireWorkerAuth } from '../guards/worker-auth.guard';

/**
 * Đăng ký các tuyến đường API Ví tiền và Rút tiền cho Worker
 * @ears .sdd/features/wallet-and-withdrawal/SPEC.md#4-dac-ta-api-endpoints
 */
export function registerWorkerWalletRoutes(
  app: FastifyInstance,
  controller: WorkerWalletController
) {
  // Lấy thông tin ví & lịch sử biến động số dư
  app.get(
    '/api/v1/worker/wallet',
    { preHandler: [requireWorkerAuth] },
    controller.getWallet.bind(controller)
  );

  // Tạo yêu cầu rút tiền về ngân hàng
  app.post(
    '/api/v1/worker/withdrawals',
    { preHandler: [requireWorkerAuth] },
    controller.createWithdrawal.bind(controller)
  );

  // Lịch sử các yêu cầu rút tiền của Worker
  app.get(
    '/api/v1/worker/withdrawals',
    { preHandler: [requireWorkerAuth] },
    controller.listWithdrawals.bind(controller)
  );
}

