import { describe, it, expect, beforeEach } from 'vitest';
import { InMemoryWalletRepository } from '../../../src/infra/repositories/in-memory-wallet.repository';
import { InMemoryWithdrawalRequestRepository } from '../../../src/infra/repositories/in-memory-withdrawal-request.repository';
import { GetWorkerWalletUseCase } from '../../../src/usecase/get-worker-wallet.usecase';
import { CreateWithdrawalRequestUseCase } from '../../../src/usecase/create-withdrawal-request.usecase';
import { ListWorkerWithdrawalsUseCase } from '../../../src/usecase/list-worker-withdrawals.usecase';
import {
  MinimumWithdrawalNotMetError,
  InsufficientWalletBalanceError,
  PendingWithdrawalExistsError,
} from '../../../src/shared/errors/claim-errors';

describe('T003-WAW: Worker Wallet & Withdrawal Use Cases', () => {
  let walletRepo: InMemoryWalletRepository;
  let withdrawalRepo: InMemoryWithdrawalRequestRepository;
  let getWalletUseCase: GetWorkerWalletUseCase;
  let createWithdrawalUseCase: CreateWithdrawalRequestUseCase;
  let listWithdrawalsUseCase: ListWorkerWithdrawalsUseCase;

  beforeEach(() => {
    walletRepo = new InMemoryWalletRepository();
    withdrawalRepo = new InMemoryWithdrawalRequestRepository(walletRepo);
    walletRepo.setLockedBalanceProvider((wId) => withdrawalRepo.getLockedBalance(wId));

    getWalletUseCase = new GetWorkerWalletUseCase(walletRepo, withdrawalRepo);
    createWithdrawalUseCase = new CreateWithdrawalRequestUseCase(walletRepo, withdrawalRepo);
    listWithdrawalsUseCase = new ListWorkerWithdrawalsUseCase(withdrawalRepo);
  });

  describe('GetWorkerWalletUseCase', () => {
    it('khởi tạo ví mới với balance=0 và lockedBalance=0 nếu worker chưa có ví', async () => {
      const result = await getWalletUseCase.execute('new-worker-1');

      expect(result.workerId).toBe('new-worker-1');
      expect(result.balance).toBe(0);
      expect(result.lockedBalance).toBe(0);
      expect(result.totalWithdrawn).toBe(0);
      expect(result.hasPendingWithdrawal).toBe(false);
      expect(result.pendingWithdrawalId).toBeNull();
      expect(result.transactions).toEqual([]);
    });

    it('trả về đúng số dư khả dụng, số Xu đang rút, tổng Xu đã rút và lịch sử giao dịch', async () => {
      const workerId = 'worker-has-coins';
      // Nạp 100.000 Xu
      await walletRepo.creditAtomic(workerId, 100000, { description: 'Duyệt nhiệm vụ 1' });
      await new Promise((resolve) => setTimeout(resolve, 10));

      // Tạo lệnh rút tiền 30.000 Xu
      await createWithdrawalUseCase.execute({
        workerId,
        amountCoins: 30000,
        bankName: 'MB Bank',
        accountNumber: '0987654321',
        accountHolderName: 'NGUYEN VAN A',
      });

      const result = await getWalletUseCase.execute(workerId);

      expect(result.balance).toBe(70000);
      expect(result.lockedBalance).toBe(30000);
      expect(result.hasPendingWithdrawal).toBe(true);
      expect(result.pendingWithdrawalId).toBeDefined();
      expect(result.transactions.length).toBe(2); // 1 nạp + 1 rút
      expect(result.transactions[0].type).toBe('WITHDRAWAL');
    });
  });

  describe('CreateWithdrawalRequestUseCase', () => {
    it('từ chối khi số Xu rút dưới 10.000 Xu (MinimumWithdrawalNotMetError)', async () => {
      const workerId = 'worker-min-test';
      await walletRepo.creditAtomic(workerId, 50000, { description: 'Nạp' });

      await expect(
        createWithdrawalUseCase.execute({
          workerId,
          amountCoins: 9999,
          bankName: 'Vietcombank',
          accountNumber: '1234567890',
          accountHolderName: 'TRAN VAN B',
        })
      ).rejects.toThrow(MinimumWithdrawalNotMetError);
    });

    it('từ chối khi số dư khả dụng không đủ (InsufficientWalletBalanceError)', async () => {
      const workerId = 'worker-low-balance';
      await walletRepo.creditAtomic(workerId, 15000, { description: 'Nạp' });

      await expect(
        createWithdrawalUseCase.execute({
          workerId,
          amountCoins: 20000,
          bankName: 'Vietcombank',
          accountNumber: '1234567890',
          accountHolderName: 'TRAN VAN B',
        })
      ).rejects.toThrow(InsufficientWalletBalanceError);
    });

    it('từ chối nếu đã có một yêu cầu PENDING_PAYOUT đang chờ duyệt', async () => {
      const workerId = 'worker-duplicate-pending';
      await walletRepo.creditAtomic(workerId, 80000, { description: 'Nạp' });

      // Lệnh 1 thành công
      await createWithdrawalUseCase.execute({
        workerId,
        amountCoins: 20000,
        bankName: 'Vietcombank',
        accountNumber: '1234567890',
        accountHolderName: 'TRAN VAN B',
      });

      // Lệnh 2 cùng worker phải bị chặn
      await expect(
        createWithdrawalUseCase.execute({
          workerId,
          amountCoins: 20000,
          bankName: 'Vietcombank',
          accountNumber: '1234567890',
          accountHolderName: 'TRAN VAN B',
        })
      ).rejects.toThrow(PendingWithdrawalExistsError);
    });

    it('tạo yêu cầu rút tiền thành công, tạm khóa đúng số Xu khả dụng', async () => {
      const workerId = 'worker-success';
      await walletRepo.creditAtomic(workerId, 50000, { description: 'Nạp' });

      const res = await createWithdrawalUseCase.execute({
        workerId,
        amountCoins: 25000,
        bankName: 'Techcombank',
        accountNumber: '19034567890',
        accountHolderName: 'pham thi c',
      });

      expect(res.id).toBeDefined();
      expect(res.workerId).toBe(workerId);
      expect(res.amountCoins).toBe(25000);
      expect(res.bankName).toBe('Techcombank');
      expect(res.accountHolderName).toBe('PHAM THI C'); // Tự động uppercase
      expect(res.status).toBe('PENDING_PAYOUT');

      // Kiểm tra ví bị khấu trừ 25.000 Xu
      const wallet = await walletRepo.findByWorkerId(workerId);
      expect(wallet?.balance).toBe(25000);
    });
  });

  describe('ListWorkerWithdrawalsUseCase', () => {
    it('lấy danh sách các lệnh rút tiền theo thứ tự thời gian mới nhất', async () => {
      const workerId = 'worker-history';
      await walletRepo.creditAtomic(workerId, 100000, { description: 'Nạp' });

      // Lệnh 1
      const req1 = await createWithdrawalUseCase.execute({
        workerId,
        amountCoins: 10000,
        bankName: 'ACB',
        accountNumber: '1122334455',
        accountHolderName: 'VO VAN D',
      });

      // Giả lập admin duyệt lệnh 1
      await withdrawalRepo.payAtomic(req1.id, 'admin-1', 'REF123');

      // Chờ 10ms để đảm bảo timestamp khác nhau
      await new Promise((resolve) => setTimeout(resolve, 15));

      // Lệnh 2 sau khi lệnh 1 đã duyệt
      const req2 = await createWithdrawalUseCase.execute({
        workerId,
        amountCoins: 20000,
        bankName: 'ACB',
        accountNumber: '1122334455',
        accountHolderName: 'VO VAN D',
      });

      const list = await listWithdrawalsUseCase.execute(workerId);

      expect(list.length).toBe(2);
      expect(list[0].id).toBe(req2.id); // Lệnh 2 mới hơn
      expect(list[0].status).toBe('PENDING_PAYOUT');
      expect(list[1].id).toBe(req1.id);
      expect(list[1].status).toBe('PAID');
    });
  });
});
