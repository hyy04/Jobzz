import { WithdrawalRequest } from '../../domain/entities/withdrawal-request.entity';
import { WorkerWallet } from '../../domain/entities/worker-wallet.entity';
import { WalletTransaction } from '../../domain/entities/wallet-transaction.entity';

export interface WithdrawalFilter {
  status?: string;
  workerId?: string;
  page?: number;
  limit?: number;
}

export interface PaginatedWithdrawals {
  items: WithdrawalRequest[];
  total: number;
  totalPages: number;
  page: number;
  limit: number;
}

/**
 * Cổng giao tiếp lưu trữ và truy xuất yêu cầu rút tiền về ngân hàng (Clean Architecture ARCH-01)
 * @ears .sdd/features/wallet-and-withdrawal/SPEC.md#51-thuc-the-withdrawalrequest--bang-withdrawal_requests
 */
export interface WithdrawalRequestRepositoryPort {
  save(request: WithdrawalRequest): Promise<void>;
  findById(id: string): Promise<WithdrawalRequest | null>;
  findPendingByWorkerId(workerId: string): Promise<WithdrawalRequest | null>;
  findByWorkerId(workerId: string): Promise<WithdrawalRequest[]>;
  findAll(filter?: WithdrawalFilter): Promise<PaginatedWithdrawals>;

  /**
   * Tạo yêu cầu rút tiền nguyên tử: Trừ ví Worker, tạo transaction WITHDRAWAL, và lưu WithdrawalRequest
   */
  createAtomic(
    request: WithdrawalRequest,
    wallet: WorkerWallet,
    transaction: WalletTransaction
  ): Promise<WithdrawalRequest>;

  /**
   * Quản trị viên xác nhận chuyển khoản thành công nguyên tử
   */
  payAtomic(
    id: string,
    adminId: string,
    payoutRefCode?: string | null,
    now?: Date
  ): Promise<WithdrawalRequest>;

  /**
   * Quản trị viên từ chối chi trả nguyên tử: Đổi trạng thái REJECTED, hoàn Xu ví và tạo transaction REFUND
   */
  rejectAtomic(
    id: string,
    adminId: string,
    rejectionReason: string,
    now?: Date
  ): Promise<{
    request: WithdrawalRequest;
    wallet: WorkerWallet;
    transaction: WalletTransaction;
  }>;
}

