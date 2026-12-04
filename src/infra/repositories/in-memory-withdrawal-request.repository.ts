import {
  WithdrawalRequestRepositoryPort,
  WithdrawalFilter,
  PaginatedWithdrawals,
} from '../../usecase/ports/withdrawal-request-repository.port';
import { WithdrawalRequest } from '../../domain/entities/withdrawal-request.entity';
import { WithdrawalStatus } from '../../domain/value-objects/withdrawal-status.vo';
import { WorkerWallet } from '../../domain/entities/worker-wallet.entity';
import { WalletTransaction } from '../../domain/entities/wallet-transaction.entity';
import { WalletPort } from '../../usecase/ports/wallet.port';
import {
  WithdrawalNotFoundError,
  PendingWithdrawalExistsError,
} from '../../shared/errors/claim-errors';

/**
 * Triển khai In-Memory cho WithdrawalRequestRepositoryPort phục vụ Unit / Integration Test
 * @ears .sdd/features/wallet-and-withdrawal/SPEC.md#51-thuc-the-withdrawalrequest--bang-withdrawal_requests
 */
export class InMemoryWithdrawalRequestRepository implements WithdrawalRequestRepositoryPort {
  private requests = new Map<string, WithdrawalRequest>();
  private locks = new Map<string, Promise<void>>();

  constructor(private walletRepo?: WalletPort) {}

  public setWalletRepository(walletRepo: WalletPort): void {
    this.walletRepo = walletRepo;
  }

  public async save(request: WithdrawalRequest): Promise<void> {
    this.requests.set(request.id, request);
  }

  public async findById(id: string): Promise<WithdrawalRequest | null> {
    return this.requests.get(id) || null;
  }

  public async findPendingByWorkerId(workerId: string): Promise<WithdrawalRequest | null> {
    const pending = Array.from(this.requests.values()).find(
      (r) => r.workerId === workerId && r.status.isPendingPayout()
    );
    return pending || null;
  }

  public async findByWorkerId(workerId: string): Promise<WithdrawalRequest[]> {
    return Array.from(this.requests.values())
      .filter((r) => r.workerId === workerId)
      .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());
  }

  public async findAll(filter?: WithdrawalFilter): Promise<PaginatedWithdrawals> {
    let list = Array.from(this.requests.values());

    if (filter?.status) {
      list = list.filter((r) => r.status.getValue() === filter.status);
    }
    if (filter?.workerId) {
      list = list.filter((r) => r.workerId === filter.workerId);
    }

    list.sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());

    const total = list.length;
    const page = Math.max(1, filter?.page || 1);
    const limit = Math.max(1, filter?.limit || 10);
    const totalPages = Math.ceil(total / limit) || 1;

    const startIndex = (page - 1) * limit;
    const items = list.slice(startIndex, startIndex + limit);

    return {
      items,
      total,
      totalPages,
      page,
      limit,
    };
  }

  public async createAtomic(
    request: WithdrawalRequest,
    wallet: WorkerWallet,
    transaction: WalletTransaction
  ): Promise<WithdrawalRequest> {
    return this.withLock(`worker-${request.workerId}`, async () => {
      // Chống Race Condition: Kiểm tra lại xem đã có pending request nào chưa
      const existing = await this.findPendingByWorkerId(request.workerId);
      if (existing) {
        throw new PendingWithdrawalExistsError(request.workerId, existing.id);
      }

      if (this.walletRepo) {
        await this.walletRepo.saveWallet(wallet);
        await this.walletRepo.saveTransaction(transaction);
      }

      this.requests.set(request.id, request);
      return request;
    });
  }

  public async payAtomic(
    id: string,
    adminId: string,
    payoutRefCode?: string | null,
    now = new Date()
  ): Promise<WithdrawalRequest> {
    return this.withLock(`withdrawal-${id}`, async () => {
      const request = this.requests.get(id);
      if (!request) {
        throw new WithdrawalNotFoundError(id);
      }

      request.pay(adminId, payoutRefCode, now);
      this.requests.set(id, request);
      return request;
    });
  }

  public async rejectAtomic(
    id: string,
    adminId: string,
    rejectionReason: string,
    now = new Date()
  ): Promise<{
    request: WithdrawalRequest;
    wallet: WorkerWallet;
    transaction: WalletTransaction;
  }> {
    return this.withLock(`withdrawal-${id}`, async () => {
      const request = this.requests.get(id);
      if (!request) {
        throw new WithdrawalNotFoundError(id);
      }

      request.reject(adminId, rejectionReason, now);
      this.requests.set(id, request);

      if (!this.walletRepo) {
        throw new Error('WalletPort is required for rejectAtomic in InMemoryWithdrawalRequestRepository');
      }

      const wallet = await this.walletRepo.getOrCreateWallet(request.workerId);
      wallet.releaseRefund(request.amountCoins, now);
      await this.walletRepo.saveWallet(wallet);

      const transaction = WalletTransaction.create({
        walletId: wallet.id,
        workerId: wallet.workerId,
        type: 'REFUND',
        amount: request.amountCoins,
        balanceAfter: wallet.balance,
        referenceId: request.id,
        description: `Hoàn ${request.amountCoins.toLocaleString('vi-VN')} Xu từ lệnh rút tiền bị từ chối (${rejectionReason})`,
        now,
      });

      await this.walletRepo.saveTransaction(transaction);

      return { request, wallet, transaction };
    });
  }

  public async getLockedBalance(workerId: string): Promise<number> {
    return Array.from(this.requests.values())
      .filter((r) => r.workerId === workerId && r.status.isPendingPayout())
      .reduce((sum, r) => sum + r.amountCoins, 0);
  }

  private async withLock<T>(key: string, fn: () => Promise<T>): Promise<T> {
    const prevLock = this.locks.get(key) || Promise.resolve();
    let releaseLock: () => void;
    const currentLock = new Promise<void>((resolve) => {
      releaseLock = resolve;
    });

    this.locks.set(key, prevLock.then(() => currentLock));

    try {
      await prevLock;
      return await fn();
    } finally {
      releaseLock!();
      if (this.locks.get(key) === currentLock) {
        this.locks.delete(key);
      }
    }
  }

  public clear(): void {
    this.requests.clear();
    this.locks.clear();
  }
}
