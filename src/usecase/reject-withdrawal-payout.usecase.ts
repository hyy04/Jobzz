import { WithdrawalRequestRepositoryPort } from './ports/withdrawal-request-repository.port';
import { WithdrawalValidationError, InvalidRejectionReasonError } from '../shared/errors/claim-errors';

export interface RejectWithdrawalPayoutInput {
  id: string;
  adminId: string;
  rejectionReason: string;
}

export interface RejectWithdrawalPayoutResponseDto {
  id: string;
  workerId: string;
  amountCoins: number;
  refundedCoins: number;
  status: string;
  rejectionReason: string;
  processedBy: string;
  rejectedAt: Date;
}

/**
 * Use case: Quản trị viên từ chối lệnh chi trả kèm lý do cụ thể (REJECTED)
 * Hoàn 100% số Xu đã tạm khóa trở lại ví khả dụng của Worker một cách nguyên tử
 * @ears .sdd/features/wallet-and-withdrawal/SPEC.md#REQ-WAW-017..021
 */
export class RejectWithdrawalPayoutUseCase {
  constructor(private readonly withdrawalRepo: WithdrawalRequestRepositoryPort) {}

  public async execute(input: RejectWithdrawalPayoutInput): Promise<RejectWithdrawalPayoutResponseDto> {
    const { id, adminId, rejectionReason } = input;

    if (!id || !id.trim()) {
      throw new WithdrawalValidationError('Mã yêu cầu rút tiền không được để trống.');
    }
    if (!adminId || !adminId.trim()) {
      throw new WithdrawalValidationError('Mã quản trị viên xử lý không được để trống.');
    }

    const reason = (rejectionReason || '').trim();
    if (reason.length < 10 || reason.length > 500) {
      throw new InvalidRejectionReasonError();
    }

    const result = await this.withdrawalRepo.rejectAtomic(
      id.trim(),
      adminId.trim(),
      reason
    );

    return {
      id: result.request.id,
      workerId: result.request.workerId,
      amountCoins: result.request.amountCoins,
      refundedCoins: result.request.amountCoins,
      status: result.request.status.getValue(),
      rejectionReason: result.request.rejectionReason!,
      processedBy: result.request.processedBy!,
      rejectedAt: result.request.rejectedAt!,
    };
  }
}
