import { FastifyRequest, FastifyReply } from 'fastify';
import { GetWorkerWalletUseCase } from '../../../usecase/get-worker-wallet.usecase';
import { CreateWithdrawalRequestUseCase } from '../../../usecase/create-withdrawal-request.usecase';
import { ListWorkerWithdrawalsUseCase } from '../../../usecase/list-worker-withdrawals.usecase';
import { createWithdrawalSchema } from '../dto/withdrawal.dto';

export class WorkerWalletController {
  constructor(
    private readonly getWalletUseCase: GetWorkerWalletUseCase,
    private readonly createWithdrawalUseCase: CreateWithdrawalRequestUseCase,
    private readonly listWithdrawalsUseCase: ListWorkerWithdrawalsUseCase
  ) {}

  public async getWallet(request: FastifyRequest, reply: FastifyReply) {
    const workerId = request.user?.id || 'anonymous-worker';
    const result = await this.getWalletUseCase.execute(workerId);

    return reply.status(200).send({
      success: true,
      data: result,
    });
  }

  public async createWithdrawal(request: FastifyRequest, reply: FastifyReply) {
    const workerId = request.user?.id || 'anonymous-worker';
    const body = createWithdrawalSchema.parse(request.body);

    const result = await this.createWithdrawalUseCase.execute({
      workerId,
      amountCoins: body.amount_coins,
      bankName: body.bank_name,
      accountNumber: body.account_number,
      accountHolderName: body.account_holder_name,
    });

    return reply.status(201).send({
      success: true,
      message: 'Tạo yêu cầu rút tiền thành công, số Xu tương ứng đã được tạm khóa.',
      data: result,
    });
  }

  public async listWithdrawals(request: FastifyRequest, reply: FastifyReply) {
    const workerId = request.user?.id || 'anonymous-worker';
    const result = await this.listWithdrawalsUseCase.execute(workerId);

    return reply.status(200).send({
      success: true,
      data: result,
    });
  }
}

