import {
  WithdrawalRequestRepositoryPort,
  WithdrawalFilter,
} from './ports/withdrawal-request-repository.port';

export interface AdminWithdrawalItemDto {
  id: string;
  workerId: string;
  amountCoins: number;
  bankName: string;
  accountNumber: string;
  accountHolderName: string;
  status: string;
  rejectionReason: string | null;
  payoutRefCode: string | null;
  processedBy: string | null;
  paidAt: Date | null;
  rejectedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface PaginatedAdminWithdrawalsResponseDto {
  items: AdminWithdrawalItemDto[];
  total: number;
  totalPages: number;
  page: number;
  limit: number;
}

/**
 * Use case: Quản trị viên truy vấn danh sách yêu cầu rút tiền toàn hệ thống có phân trang và bộ lọc
 * @ears .sdd/features/wallet-and-withdrawal/SPEC.md#REQ-WAW-011
 */
export class ListAdminWithdrawalsUseCase {
  constructor(private readonly withdrawalRepo: WithdrawalRequestRepositoryPort) {}

  public async execute(filter?: WithdrawalFilter): Promise<PaginatedAdminWithdrawalsResponseDto> {
    const result = await this.withdrawalRepo.findAll(filter);

    return {
      items: result.items.map((item) => ({
        id: item.id,
        workerId: item.workerId,
        amountCoins: item.amountCoins,
        bankName: item.bankInfo.bankName,
        accountNumber: item.bankInfo.accountNumber,
        accountHolderName: item.bankInfo.accountHolderName,
        status: item.status.getValue(),
        rejectionReason: item.rejectionReason,
        payoutRefCode: item.payoutRefCode,
        processedBy: item.processedBy,
        paidAt: item.paidAt,
        rejectedAt: item.rejectedAt,
        createdAt: item.createdAt,
        updatedAt: item.updatedAt,
      })),
      total: result.total,
      totalPages: result.totalPages,
      page: result.page,
      limit: result.limit,
    };
  }
}

