import { PrismaClient } from '@prisma/client';
import {
  WithdrawalRequestRepositoryPort,
  WithdrawalFilter,
  PaginatedWithdrawals,
} from '../../usecase/ports/withdrawal-request-repository.port';
import { WithdrawalRequest } from '../../domain/entities/withdrawal-request.entity';
import { WithdrawalStatus } from '../../domain/value-objects/withdrawal-status.vo';
import { BankInfo } from '../../domain/value-objects/bank-info.vo';
import { WorkerWallet } from '../../domain/entities/worker-wallet.entity';
import { WalletTransaction, WalletTransactionType } from '../../domain/entities/wallet-transaction.entity';
import { getPrismaClient } from '../database/prisma-client';
import {
  WithdrawalNotFoundError,
  PendingWithdrawalExistsError,
  WithdrawalAlreadyProcessedError,
} from '../../shared/errors/claim-errors';

/**
 * Repository quản lý Yêu cầu rút tiền trên PostgreSQL qua Prisma ORM
 * Bọc các thao tác trong Transaction bảo đảm tính nhất quán và nguyên tử (ACID)
 * @ears .sdd/features/wallet-and-withdrawal/SPEC.md#51-thuc-the-withdrawalrequest--bang-withdrawal_requests
 */
export class PrismaWithdrawalRequestRepository implements WithdrawalRequestRepositoryPort {
  constructor(private readonly prisma: PrismaClient = getPrismaClient()) {}

  public async save(request: WithdrawalRequest): Promise<void> {
    await (this.prisma as any).withdrawalRequest.upsert({
      where: { id: request.id },
      create: {
        id: request.id,
        worker_id: request.workerId,
        amount_coins: request.amountCoins,
        bank_name: request.bankInfo.bankName,
        account_number: request.bankInfo.accountNumber,
        account_holder_name: request.bankInfo.accountHolderName,
        status: request.status,
        rejection_reason: request.rejectionReason,
        payout_ref_code: request.payoutRefCode,
        processed_by: request.processedBy,
        paid_at: request.paidAt,
        rejected_at: request.rejectedAt,
        created_at: request.createdAt,
        updated_at: request.updatedAt,
      },
      update: {
        status: request.status,
        rejection_reason: request.rejectionReason,
        payout_ref_code: request.payoutRefCode,
        processed_by: request.processedBy,
        paid_at: request.paidAt,
        rejected_at: request.rejectedAt,
        updated_at: request.updatedAt,
      },
    });
  }

  public async findById(id: string): Promise<WithdrawalRequest | null> {
    const raw = await (this.prisma as any).withdrawalRequest.findUnique({
      where: { id },
    });
    if (!raw) return null;
    return this.mapToEntity(raw);
  }

  public async findPendingByWorkerId(workerId: string): Promise<WithdrawalRequest | null> {
    const raw = await (this.prisma as any).withdrawalRequest.findFirst({
      where: {
        worker_id: workerId,
        status: WithdrawalStatus.PENDING_PAYOUT,
      },
    });
    if (!raw) return null;
    return this.mapToEntity(raw);
  }

  public async findByWorkerId(workerId: string): Promise<WithdrawalRequest[]> {
    const rawList = await (this.prisma as any).withdrawalRequest.findMany({
      where: { worker_id: workerId },
      orderBy: { created_at: 'desc' },
    });
    return rawList.map((raw: any) => this.mapToEntity(raw));
  }

  public async findAll(filter?: WithdrawalFilter): Promise<PaginatedWithdrawals> {
    const where: any = {};
    if (filter?.status) {
      where.status = filter.status;
    }
    if (filter?.workerId) {
      where.worker_id = filter.workerId;
    }

    const page = Math.max(1, filter?.page || 1);
    const limit = Math.max(1, filter?.limit || 10);
    const skip = (page - 1) * limit;

    const [total, rawList] = await Promise.all([
      (this.prisma as any).withdrawalRequest.count({ where }),
      (this.prisma as any).withdrawalRequest.findMany({
        where,
        orderBy: { created_at: 'desc' },
        skip,
        take: limit,
      }),
    ]);

    const totalPages = Math.ceil(total / limit) || 1;
    const items = rawList.map((raw: any) => this.mapToEntity(raw));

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
    return (this.prisma as any).$transaction(async (tx: any) => {
      // Kiểm tra có lệnh rút tiền đang PENDING_PAYOUT không
      const existing = await tx.withdrawalRequest.findFirst({
        where: {
          worker_id: request.workerId,
          status: WithdrawalStatus.PENDING_PAYOUT,
        },
      });

      if (existing) {
        throw new PendingWithdrawalExistsError(request.workerId, existing.id);
      }

      // Cập nhật ví Worker
      await tx.workerWallet.update({
        where: { worker_id: wallet.workerId },
        data: {
          balance: wallet.balance,
          updated_at: wallet.updatedAt,
        },
      });

      // Lưu transaction WITHDRAWAL
      await tx.walletTransaction.create({
        data: {
          id: transaction.id,
          wallet_id: transaction.walletId,
          worker_id: transaction.workerId,
          type: transaction.type,
          amount: transaction.amount,
          balance_after: transaction.balanceAfter,
          reference_id: transaction.referenceId,
          description: transaction.description,
          created_at: transaction.createdAt,
        },
      });

      // Tạo WithdrawalRequest
      const rawRequest = await tx.withdrawalRequest.create({
        data: {
          id: request.id,
          worker_id: request.workerId,
          amount_coins: request.amountCoins,
          bank_name: request.bankInfo.bankName,
          account_number: request.bankInfo.accountNumber,
          account_holder_name: request.bankInfo.accountHolderName,
          status: request.status,
          rejection_reason: request.rejectionReason,
          payout_ref_code: request.payoutRefCode,
          processed_by: request.processedBy,
          paid_at: request.paidAt,
          rejected_at: request.rejectedAt,
          created_at: request.createdAt,
          updated_at: request.updatedAt,
        },
      });

      return this.mapToEntity(rawRequest);
    });
  }

  public async payAtomic(
    id: string,
    adminId: string,
    payoutRefCode?: string | null,
    now = new Date()
  ): Promise<WithdrawalRequest> {
    return (this.prisma as any).$transaction(async (tx: any) => {
      const raw = await tx.withdrawalRequest.findUnique({
        where: { id },
      });
      if (!raw) {
        throw new WithdrawalNotFoundError(id);
      }

      if (raw.status !== WithdrawalStatus.PENDING_PAYOUT) {
        throw new WithdrawalAlreadyProcessedError(id, raw.status);
      }

      const entity = this.mapToEntity(raw);
      entity.pay(adminId, payoutRefCode, now);

      const updated = await tx.withdrawalRequest.update({
        where: { id },
        data: {
          status: entity.status,
          processed_by: entity.processedBy,
          payout_ref_code: entity.payoutRefCode,
          paid_at: entity.paidAt,
          updated_at: entity.updatedAt,
        },
      });

      return this.mapToEntity(updated);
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
    return (this.prisma as any).$transaction(async (tx: any) => {
      const raw = await tx.withdrawalRequest.findUnique({
        where: { id },
      });
      if (!raw) {
        throw new WithdrawalNotFoundError(id);
      }

      if (raw.status !== WithdrawalStatus.PENDING_PAYOUT) {
        throw new WithdrawalAlreadyProcessedError(id, raw.status);
      }

      const entity = this.mapToEntity(raw);
      entity.reject(adminId, rejectionReason, now);

      // Cập nhật request
      const updated = await tx.withdrawalRequest.update({
        where: { id },
        data: {
          status: entity.status,
          processed_by: entity.processedBy,
          rejection_reason: entity.rejectionReason,
          rejected_at: entity.rejectedAt,
          updated_at: entity.updatedAt,
        },
      });

      // Lấy và cộng lại ví
      const rawWallet = await tx.workerWallet.update({
        where: { worker_id: entity.workerId },
        data: {
          balance: { increment: entity.amountCoins },
          updated_at: now,
        },
      });

      const wallet = WorkerWallet.reconstitute({
        id: rawWallet.id,
        workerId: rawWallet.worker_id,
        balance: rawWallet.balance,
        createdAt: rawWallet.created_at,
        updatedAt: rawWallet.updated_at,
      });

      // Tạo transaction REFUND
      const txId = `tx-${Date.now()}-${Math.random().toString(36).substring(2, 9)}`;
      const rawTx = await tx.walletTransaction.create({
        data: {
          id: txId,
          wallet_id: wallet.id,
          worker_id: wallet.workerId,
          type: 'REFUND',
          amount: entity.amountCoins,
          balance_after: wallet.balance,
          reference_id: entity.id,
          description: `Hoàn ${entity.amountCoins.toLocaleString('vi-VN')} Xu từ lệnh rút tiền bị từ chối (${rejectionReason})`,
          created_at: now,
        },
      });

      const transaction = WalletTransaction.reconstitute({
        id: rawTx.id,
        walletId: rawTx.wallet_id,
        workerId: rawTx.worker_id,
        type: rawTx.type as WalletTransactionType,
        amount: rawTx.amount,
        balanceAfter: rawTx.balance_after,
        referenceId: rawTx.reference_id,
        description: rawTx.description,
        createdAt: rawTx.created_at,
      });

      return {
        request: this.mapToEntity(updated),
        wallet,
        transaction,
      };
    });
  }

  private mapToEntity(raw: any): WithdrawalRequest {
    return WithdrawalRequest.reconstitute({
      id: raw.id,
      workerId: raw.worker_id,
      amountCoins: raw.amount_coins,
      bankInfo: BankInfo.create({
        bankName: raw.bank_name,
        accountNumber: raw.account_number,
        accountHolderName: raw.account_holder_name,
      }),
      status: raw.status as WithdrawalStatus,
      rejectionReason: raw.rejection_reason,
      payoutRefCode: raw.payout_ref_code,
      processedBy: raw.processed_by,
      paidAt: raw.paid_at,
      rejectedAt: raw.rejected_at,
      createdAt: raw.created_at,
      updatedAt: raw.updated_at,
    });
  }
}

