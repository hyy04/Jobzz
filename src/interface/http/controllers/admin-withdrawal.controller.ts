import { FastifyRequest, FastifyReply } from 'fastify';
import { ListAdminWithdrawalsUseCase } from '../../../usecase/list-admin-withdrawals.usecase';
import { ProcessWithdrawalPayoutUseCase } from '../../../usecase/process-withdrawal-payout.usecase';
import { RejectWithdrawalPayoutUseCase } from '../../../usecase/reject-withdrawal-payout.usecase';
import {
  listWithdrawalsQuerySchema,
  processPayoutSchema,
  rejectPayoutSchema,
} from '../dto/withdrawal.dto';

export class AdminWithdrawalController {
  constructor(
    private readonly listWithdrawalsUseCase: ListAdminWithdrawalsUseCase,
    private readonly processPayoutUseCase: ProcessWithdrawalPayoutUseCase,
    private readonly rejectPayoutUseCase: RejectWithdrawalPayoutUseCase
  ) {}

  public async listWithdrawals(request: FastifyRequest, reply: FastifyReply) {
    const query = listWithdrawalsQuerySchema.parse(request.query);

    const result = await this.listWithdrawalsUseCase.execute({
      status: query.status,
      workerId: query.worker_id,
      page: query.page,
      limit: query.limit,
    });

    return reply.status(200).send({
      success: true,
      data: result,
    });
  }

  public async payWithdrawal(request: FastifyRequest<{ Params: { id: string } }>, reply: FastifyReply) {
    const { id } = request.params;
    const adminId = request.user?.id || 'admin-system';
    const body = processPayoutSchema.parse(request.body || {});

    const result = await this.processPayoutUseCase.execute({
      id,
      adminId,
      payoutRefCode: body.payout_ref_code,
    });

    return reply.status(200).send({
      success: true,
      message: 'Xác nhận chuyển khoản thành công, tất toán số Xu rút.',
      data: result,
    });
  }

  public async rejectWithdrawal(request: FastifyRequest<{ Params: { id: string } }>, reply: FastifyReply) {
    const { id } = request.params;
    const adminId = request.user?.id || 'admin-system';
    const body = rejectPayoutSchema.parse(request.body);

    const result = await this.rejectPayoutUseCase.execute({
      id,
      adminId,
      rejectionReason: body.rejection_reason,
    });

    return reply.status(200).send({
      success: true,
      message: 'Từ chối yêu cầu rút tiền thành công, 100% số Xu đã được hoàn trả về ví Worker.',
      data: result,
    });
  }
}

