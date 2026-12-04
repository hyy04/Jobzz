import { WalletPort } from './ports/wallet.port';
import { WithdrawalRequestRepositoryPort } from './ports/withdrawal-request-repository.port';

export interface WorkerWalletResponseDto {
  workerId: string;
  balance: number;
  lockedBalance: number;
  totalWithdrawn: number;
  hasPendingWithdrawal: boolean;
  pendingWithdrawalId: string | null;
  transactions: Array<{
    id: string;
    type: string;
    amount: number;
    balanceAfter: number;
    referenceId: string | null;
    description: string;
    createdAt: Date;
  }>;
}

/**
 * Use case: Worker truy vấn thông tin ví cá nhân, số dư khả dụng, số Xu đang rút và lịch sử giao dịch
 * @ears .sdd/features/wallet-and-withdrawal/SPEC.md#REQ-WAW-001..004
 */
export class GetWorkerWalletUseCase {
  constructor(
    private readonly walletRepo: WalletPort,
    private readonly withdrawalRepo: WithdrawalRequestRepositoryPort
  ) {}

  public async execute(workerId: string): Promise<WorkerWalletResponseDto> {
    const wallet = await this.walletRepo.getOrCreateWallet(workerId);
    const lockedBalance = await this.walletRepo.getLockedBalance(workerId);

    const [allWithdrawals, pendingWithdrawal, allTransactions] = await Promise.all([
      this.withdrawalRepo.findByWorkerId(workerId),
      this.withdrawalRepo.findPendingByWorkerId(workerId),
      this.walletRepo.findTransactionsByWorkerId(workerId),
    ]);

    // Tổng số Xu đã rút thành công (PAID)
    const totalWithdrawn = allWithdrawals
      .filter((w) => w.status.isPaid())
      .reduce((sum, w) => sum + w.amountCoins, 0);

    // Lấy tối đa 20 giao dịch gần nhất
    const recentTransactions = allTransactions.slice(0, 20).map((tx) => ({
      id: tx.id,
      type: tx.type,
      amount: tx.amount,
      balanceAfter: tx.balanceAfter,
      referenceId: tx.referenceId,
      description: tx.description,
      createdAt: tx.createdAt,
    }));

    return {
      workerId: wallet.workerId,
      balance: wallet.balance,
      lockedBalance,
      totalWithdrawn,
      hasPendingWithdrawal: !!pendingWithdrawal,
      pendingWithdrawalId: pendingWithdrawal ? pendingWithdrawal.id : null,
      transactions: recentTransactions,
    };
  }
}

