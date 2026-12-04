import { WithdrawalRequestRepositoryPort } from './ports/withdrawal-request-repository.port';
import { WithdrawalValidationError } from '../shared/errors/claim-errors';

export interface ProcessWithdrawalPayoutInput {
  id: string;
  adminId: string;
  payoutRefCode?: string | null;
}

export interface ProcessWithdrawalPayoutResponseDto {
  id: string;
  workerId: string;
  amountCoins: number;
  status: string;
  payoutRefCode: string | null;
  processedBy: string;
  paidAt: Date;
}

/**
 * Use case: Quản trị viên xác nhận đã chuyển khoản ngân hàng thành công (PAID)
 * Tất toán vĩnh viễn số Xu đã tạm khóa của Worker
 * @ears .sdd/features/wallet-and-withdrawal/SPEC.md#REQ-WAW-012..016
 */
export class ProcessWithdrawalPayoutUseCase {
  constructor(private readonly withdrawalRepo: WithdrawalRequestRepositoryPort) {}

  public async execute(input: ProcessWithdrawalPayoutInput): Promise<ProcessWithdrawalPayoutResponseDto> {
    const { id, adminId, payoutRefCode } = input;

    if (!id || !id.trim()) {
      throw new WithdrawalValidationError('Mã yêu cầu rút tiền không được để trống.');
    }
    if (!adminId || !adminId.trim()) {
      throw new WithdrawalValidationError('Mã quản trị viên xử lý không được để trống.');
    }

    const paidRequest = await this.withdrawalRepo.payAtomic(
      id.trim(),
      adminId.trim(),
      payoutRefCode ? payoutRefCode.trim() : null
    );

    return {
      id: paidRequest.id,
      workerId: paidRequest.workerId,
      amountCoins: paidRequest.amountCoins,
      status: paidRequest.status.getValue(),
      payoutRefCode: paidRequest.payoutRefCode,
      processedBy: paidRequest.processedBy!,
      paidAt: paidRequest.paidAt!,
    };
  }
}
