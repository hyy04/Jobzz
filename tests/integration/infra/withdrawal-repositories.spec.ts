import { describe, it, expect, beforeEach } from 'vitest';
import { InMemoryWithdrawalRequestRepository } from '../../../src/infra/repositories/in-memory-withdrawal-request.repository';
import { InMemoryWalletRepository } from '../../../src/infra/repositories/in-memory-wallet.repository';
import { WithdrawalRequest } from '../../../src/domain/entities/withdrawal-request.entity';
import { BankInfo } from '../../../src/domain/value-objects/bank-info.vo';
import { WithdrawalStatus } from '../../../src/domain/value-objects/withdrawal-status.vo';
import { WalletTransaction } from '../../../src/domain/entities/wallet-transaction.entity';
import {
  WithdrawalNotFoundError,
  PendingWithdrawalExistsError,
  WithdrawalAlreadyProcessedError,
} from '../../../src/shared/errors/claim-errors';

describe('T002-WAW: Withdrawal Repositories Integration Test', () => {
  let walletRepo: InMemoryWalletRepository;
  let withdrawalRepo: InMemoryWithdrawalRequestRepository;

  beforeEach(async () => {
    walletRepo = new InMemoryWalletRepository();
    withdrawalRepo = new InMemoryWithdrawalRequestRepository(walletRepo);
    walletRepo.setLockedBalanceProvider((wId) => withdrawalRepo.getLockedBalance(wId));
  });

  it('T002.1: createAtomic should debit wallet, record WITHDRAWAL transaction, and persist withdrawal request', async () => {
    const workerId = 'worker-1';
    // Nạp sẵn 50.000 Xu vào ví
    await walletRepo.creditAtomic(workerId, 50000, { description: 'Thưởng nhiệm vụ ban đầu' });
    const wallet = await walletRepo.getOrCreateWallet(workerId);

    const bankInfo = BankInfo.create({
      bankName: 'MB Bank',
      accountNumber: '0987654321',
      accountHolderName: 'NGUYEN VAN A',
    });

    const amount = 20000;
    const request = WithdrawalRequest.create({
      workerId,
      amountCoins: amount,
      bankInfo,
    });

    wallet.holdForWithdrawal(amount);
    const tx = WalletTransaction.create({
      walletId: wallet.id,
      workerId,
      type: 'WITHDRAWAL',
      amount,
      balanceAfter: wallet.balance,
      referenceId: request.id,
      description: `Yêu cầu rút ${amount} Xu về MB Bank`,
    });

    const saved = await withdrawalRepo.createAtomic(request, wallet, tx);

    expect(saved.id).toBe(request.id);
    expect(saved.status.getValue()).toBe(WithdrawalStatus.PENDING_PAYOUT);

    // Kiểm tra ví đã trừ Xu: 50.000 - 20.000 = 30.000
    const updatedWallet = await walletRepo.findByWorkerId(workerId);
    expect(updatedWallet?.balance).toBe(30000);

    // Kiểm tra locked balance: 20.000
    const locked = await walletRepo.getLockedBalance(workerId);
    expect(locked).toBe(20000);

    // Kiểm tra transaction WITHDRAWAL
    const txs = await walletRepo.findTransactionsByWorkerId(workerId);
    expect(txs.some((t) => t.type === 'WITHDRAWAL' && t.amount === 20000)).toBe(true);
  });

  it('T002.2: createAtomic should reject if another PENDING_PAYOUT request exists for same worker', async () => {
    const workerId = 'worker-2';
    await walletRepo.creditAtomic(workerId, 50000, { description: 'Thưởng nhiệm vụ ban đầu' });
    const wallet = await walletRepo.getOrCreateWallet(workerId);

    const bankInfo = BankInfo.create({
      bankName: 'Vietcombank',
      accountNumber: '1234567890',
      accountHolderName: 'TRAN VAN B',
    });

    const req1 = WithdrawalRequest.create({ workerId, amountCoins: 15000, bankInfo });
    wallet.holdForWithdrawal(15000);
    const tx1 = WalletTransaction.create({
      walletId: wallet.id,
      workerId,
      type: 'WITHDRAWAL',
      amount: 15000,
      balanceAfter: wallet.balance,
      description: 'Rút Xu test 1',
    });
    await withdrawalRepo.createAtomic(req1, wallet, tx1);

    // Thử tạo request thứ 2
    const req2 = WithdrawalRequest.create({ workerId, amountCoins: 15000, bankInfo });
    wallet.holdForWithdrawal(15000);
    const tx2 = WalletTransaction.create({
      walletId: wallet.id,
      workerId,
      type: 'WITHDRAWAL',
      amount: 15000,
      balanceAfter: wallet.balance,
      description: 'Rút Xu test 2',
    });

    await expect(withdrawalRepo.createAtomic(req2, wallet, tx2)).rejects.toThrow(
      PendingWithdrawalExistsError
    );
  });

  it('T002.3: payAtomic should transition status to PAID with admin credentials and ref code', async () => {
    const workerId = 'worker-3';
    await walletRepo.creditAtomic(workerId, 40000, { description: 'Ban đầu' });
    const wallet = await walletRepo.getOrCreateWallet(workerId);

    const bankInfo = BankInfo.create({
      bankName: 'Techcombank',
      accountNumber: '1903456789',
      accountHolderName: 'LE THI C',
    });
    const request = WithdrawalRequest.create({ workerId, amountCoins: 20000, bankInfo });
    wallet.holdForWithdrawal(20000);
    const tx = WalletTransaction.create({
      walletId: wallet.id,
      workerId,
      type: 'WITHDRAWAL',
      amount: 20000,
      balanceAfter: wallet.balance,
      description: 'Rút Xu test 3',
    });
    await withdrawalRepo.createAtomic(request, wallet, tx);

    const paid = await withdrawalRepo.payAtomic(request.id, 'admin-99', 'FT261124888');

    expect(paid.status.getValue()).toBe(WithdrawalStatus.PAID);
    expect(paid.processedBy).toBe('admin-99');
    expect(paid.payoutRefCode).toBe('FT261124888');
    expect(paid.paidAt).toBeInstanceOf(Date);

    // Locked balance sau khi PAID phải về 0
    const locked = await walletRepo.getLockedBalance(workerId);
    expect(locked).toBe(0);

    // Thử pay lại lần nữa phải ném WithdrawalAlreadyProcessedError
    await expect(withdrawalRepo.payAtomic(request.id, 'admin-99')).rejects.toThrow(
      WithdrawalAlreadyProcessedError
    );
  });

  it('T002.4: rejectAtomic should refund 100% coins to wallet, record REFUND transaction, and set REJECTED', async () => {
    const workerId = 'worker-4';
    await walletRepo.creditAtomic(workerId, 30000, { description: 'Ban đầu' });
    const wallet = await walletRepo.getOrCreateWallet(workerId);

    const bankInfo = BankInfo.create({
      bankName: 'ACB',
      accountNumber: '246813579',
      accountHolderName: 'PHAM VAN D',
    });
    const request = WithdrawalRequest.create({ workerId, amountCoins: 25000, bankInfo });
    wallet.holdForWithdrawal(25000);
    const tx = WalletTransaction.create({
      walletId: wallet.id,
      workerId,
      type: 'WITHDRAWAL',
      amount: 25000,
      balanceAfter: wallet.balance,
      description: 'Rút Xu test 4',
    });
    await withdrawalRepo.createAtomic(request, wallet, tx);

    expect((await walletRepo.findByWorkerId(workerId))?.balance).toBe(5000);

    const result = await withdrawalRepo.rejectAtomic(
      request.id,
      'admin-88',
      'Sai số tài khoản ngân hàng thụ hưởng'
    );

    expect(result.request.status.getValue()).toBe(WithdrawalStatus.REJECTED);
    expect(result.request.rejectionReason).toBe('Sai số tài khoản ngân hàng thụ hưởng');
    expect(result.request.processedBy).toBe('admin-88');

    // Ví đã được hoàn trả lại: 5.000 + 25.000 = 30.000
    const refundedWallet = await walletRepo.findByWorkerId(workerId);
    expect(refundedWallet?.balance).toBe(30000);

    // Locked balance về 0
    const locked = await walletRepo.getLockedBalance(workerId);
    expect(locked).toBe(0);

    // Transaction REFUND
    const txs = await walletRepo.findTransactionsByWorkerId(workerId);
    const refundTx = txs.find((t) => t.type === 'REFUND');
    expect(refundTx).toBeDefined();
    expect(refundTx?.amount).toBe(25000);
    expect(refundTx?.balanceAfter).toBe(30000);

    // Thử reject lần nữa phải ném lỗi
    await expect(
      withdrawalRepo.rejectAtomic(request.id, 'admin-88', 'Lý do từ chối khác')
    ).rejects.toThrow(WithdrawalAlreadyProcessedError);
  });

  it('T002.5: findAll should support filtering and pagination', async () => {
    const bankInfo = BankInfo.create({
      bankName: 'VPBank',
      accountNumber: '9988776655',
      accountHolderName: 'HOANG VAN E',
    });

    for (let i = 1; i <= 5; i++) {
      const req = WithdrawalRequest.create({
        workerId: `worker-batch-${i}`,
        amountCoins: 10000 * i,
        bankInfo,
      });
      await withdrawalRepo.save(req);
    }

    const page1 = await withdrawalRepo.findAll({ page: 1, limit: 2 });
    expect(page1.items.length).toBe(2);
    expect(page1.total).toBe(5);
    expect(page1.totalPages).toBe(3);

    const page3 = await withdrawalRepo.findAll({ page: 3, limit: 2 });
    expect(page3.items.length).toBe(1);

    const filterWorker = await withdrawalRepo.findAll({ workerId: 'worker-batch-1' });
    expect(filterWorker.items.length).toBe(1);
    expect(filterWorker.items[0].workerId).toBe('worker-batch-1');
  });

  it('T002.6: should throw WithdrawalNotFoundError when id does not exist', async () => {
    await expect(withdrawalRepo.payAtomic('non-existent-id', 'admin-1')).rejects.toThrow(
      WithdrawalNotFoundError
    );
    await expect(
      withdrawalRepo.rejectAtomic('non-existent-id', 'admin-1', 'Lý do từ chối 123456')
    ).rejects.toThrow(WithdrawalNotFoundError);
  });
});
