import { FastifyInstance } from 'fastify';
import { AdminWithdrawalController } from '../controllers/admin-withdrawal.controller';
import { requireAdminAuth } from '../guards/admin-auth.guard';

/**
 * Đăng ký các tuyến đường API Quản lý Chi trả (Payout Hub) cho Quản trị viên
 * @ears .sdd/features/wallet-and-withdrawal/SPEC.md#4-dac-ta-api-endpoints
 */
export function registerAdminWithdrawalRoutes(
  app: FastifyInstance,
  controller: AdminWithdrawalController
) {
  // Danh sách yêu cầu rút tiền toàn hệ thống có phân trang & lọc
  app.get(
    '/api/v1/admin/withdrawals',
    { preHandler: [requireAdminAuth] },
    controller.listWithdrawals.bind(controller)
  );

  // Xác nhận đã chuyển khoản ngân hàng thành công (PAID)
  app.post(
    '/api/v1/admin/withdrawals/:id/pay',
    { preHandler: [requireAdminAuth] },
    controller.payWithdrawal.bind(controller) as any
  );

  // Từ chối lệnh chi trả kèm lý do và hoàn Xu vào ví (REJECTED)
  app.post(
    '/api/v1/admin/withdrawals/:id/reject',
    { preHandler: [requireAdminAuth] },
    controller.rejectWithdrawal.bind(controller) as any
  );
}
