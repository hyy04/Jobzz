import { WithdrawalRequestRepositoryPort } from './ports/withdrawal-request-repository.port';

export interface WorkerWithdrawalItemDto {
  id: string;
  workerId: string;
  amountCoins: number;
  bankName: string;
  accountNumber: string;
  accountHolderName: string;
  status: string;
  rejectionReason: string | null;
  payoutRefCode: string | null;
  paidAt: Date | null;
  rejectedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

/**
 * Use case: Worker lấy danh sách các yêu cầu rút tiền của chính mình theo thứ tự thời gian mới nhất
 * @ears .sdd/features/wallet-and-withdrawal/SPEC.md#REQ-WAW-010
 */
export class ListWorkerWithdrawalsUseCase {
  constructor(private readonly withdrawalRepo: WithdrawalRequestRepositoryPort) {}

  public async execute(workerId: string): Promise<WorkerWithdrawalItemDto[]> {
    const list = await this.withdrawalRepo.findByWorkerId(workerId);

    return list.map((item) => ({
      id: item.id,
      workerId: item.workerId,
      amountCoins: item.amountCoins,
      bankName: item.bankInfo.bankName,
      accountNumber: item.bankInfo.accountNumber,
      accountHolderName: item.bankInfo.accountHolderName,
      status: item.status.getValue(),
      rejectionReason: item.rejectionReason,
      payoutRefCode: item.payoutRefCode,
      paidAt: item.paidAt,
      rejectedAt: item.rejectedAt,
      createdAt: item.createdAt,
      updatedAt: item.updatedAt,
    }));
  }
}

