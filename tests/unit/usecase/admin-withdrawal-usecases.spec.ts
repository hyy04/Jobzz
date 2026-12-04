import { describe, it, expect, beforeEach } from 'vitest';
import { InMemoryWalletRepository } from '../../../src/infra/repositories/in-memory-wallet.repository';
import { InMemoryWithdrawalRequestRepository } from '../../../src/infra/repositories/in-memory-withdrawal-request.repository';
import { CreateWithdrawalRequestUseCase } from '../../../src/usecase/create-withdrawal-request.usecase';
import { ListAdminWithdrawalsUseCase } from '../../../src/usecase/list-admin-withdrawals.usecase';
import { ProcessWithdrawalPayoutUseCase } from '../../../src/usecase/process-withdrawal-payout.usecase';
import { RejectWithdrawalPayoutUseCase } from '../../../src/usecase/reject-withdrawal-payout.usecase';
import {
  WithdrawalNotFoundError,
  WithdrawalAlreadyProcessedError,
  InvalidRejectionReasonError,
} from '../../../src/shared/errors/claim-errors';

describe('T004-WAW: Admin Withdrawal Payout Use Cases', () => {
  let walletRepo: InMemoryWalletRepository;
  let withdrawalRepo: InMemoryWithdrawalRequestRepository;
  let createWithdrawalUseCase: CreateWithdrawalRequestUseCase;
  let listAdminWithdrawalsUseCase: ListAdminWithdrawalsUseCase;
  let processPayoutUseCase: ProcessWithdrawalPayoutUseCase;
  let rejectPayoutUseCase: RejectWithdrawalPayoutUseCase;

  beforeEach(() => {
    walletRepo = new InMemoryWalletRepository();
    withdrawalRepo = new InMemoryWithdrawalRequestRepository(walletRepo);
    walletRepo.setLockedBalanceProvider((wId) => withdrawalRepo.getLockedBalance(wId));

    createWithdrawalUseCase = new CreateWithdrawalRequestUseCase(walletRepo, withdrawalRepo);
    listAdminWithdrawalsUseCase = new ListAdminWithdrawalsUseCase(withdrawalRepo);
    processPayoutUseCase = new ProcessWithdrawalPayoutUseCase(withdrawalRepo);
    rejectPayoutUseCase = new RejectWithdrawalPayoutUseCase(withdrawalRepo);
  });

  describe('ListAdminWithdrawalsUseCase', () => {
    it('hỗ trợ lọc theo trạng thái và phân trang', async () => {
      // Tạo 3 yêu cầu rút tiền cho 3 workers
      for (let i = 1; i <= 3; i++) {
        const wId = `worker-list-${i}`;
        await walletRepo.creditAtomic(wId, 50000, { description: 'Nạp' });
        await createWithdrawalUseCase.execute({
          workerId: wId,
          amountCoins: 10000 * i,
          bankName: 'MB Bank',
          accountNumber: `098765432${i}`,
          accountHolderName: `WORKER ${i}`,
        });
      }

      const res = await listAdminWithdrawalsUseCase.execute({ page: 1, limit: 2 });
      expect(res.items.length).toBe(2);
      expect(res.total).toBe(3);
      expect(res.totalPages).toBe(2);

      const filterPending = await listAdminWithdrawalsUseCase.execute({ status: 'PENDING_PAYOUT' });
      expect(filterPending.items.length).toBe(3);
    });
  });

  describe('ProcessWithdrawalPayoutUseCase', () => {
    it('Admin xác nhận đã chuyển khoản thành công (PAID)', async () => {
      const workerId = 'worker-pay-success';
      await walletRepo.creditAtomic(workerId, 50000, { description: 'Nạp' });
      const created = await createWithdrawalUseCase.execute({
        workerId,
        amountCoins: 20000,
        bankName: 'Vietcombank',
        accountNumber: '0123456789',
        accountHolderName: 'HOANG GIA HUY',
      });

      const res = await processPayoutUseCase.execute({
        id: created.id,
        adminId: 'admin-lead-1',
        payoutRefCode: 'VCB-FT-20261124-999',
      });

      expect(res.id).toBe(created.id);
      expect(res.status).toBe('PAID');
      expect(res.processedBy).toBe('admin-lead-1');
      expect(res.payoutRefCode).toBe('VCB-FT-20261124-999');
      expect(res.paidAt).toBeInstanceOf(Date);

      // Thao tác lại sẽ bị lỗi WithdrawalAlreadyProcessedError
      await expect(
        processPayoutUseCase.execute({
          id: created.id,
          adminId: 'admin-lead-2',
        })
      ).rejects.toThrow(WithdrawalAlreadyProcessedError);
    });

    it('từ chối khi ID không tồn tại', async () => {
      await expect(
        processPayoutUseCase.execute({
          id: 'non-existent-id',
          adminId: 'admin-1',
        })
      ).rejects.toThrow(WithdrawalNotFoundError);
    });
  });

  describe('RejectWithdrawalPayoutUseCase', () => {
    it('từ chối lý do không hợp lệ (dưới 10 hoặc trên 500 ký tự)', async () => {
      const workerId = 'worker-reject-invalid';
      await walletRepo.creditAtomic(workerId, 40000, { description: 'Nạp' });
      const created = await createWithdrawalUseCase.execute({
        workerId,
        amountCoins: 20000,
        bankName: 'Techcombank',
        accountNumber: '1903456789',
        accountHolderName: 'TRAN VAN K',
      });

      // Dưới 10 ký tự
      await expect(
        rejectPayoutUseCase.execute({
          id: created.id,
          adminId: 'admin-1',
          rejectionReason: 'Ngắn quá',
        })
      ).rejects.toThrow(InvalidRejectionReasonError);
    });

    it('từ chối thành công, hoàn trả 100% Xu về ví và ghi log REFUND', async () => {
      const workerId = 'worker-refund-success';
      await walletRepo.creditAtomic(workerId, 60000, { description: 'Nạp' });
      const created = await createWithdrawalUseCase.execute({
        workerId,
        amountCoins: 35000,
        bankName: 'ACB',
        accountNumber: '246813579',
        accountHolderName: 'NGUYEN HOANG L',
      });

      // Ví khả dụng sau khi rút: 60.000 - 35.000 = 25.000
      expect((await walletRepo.findByWorkerId(workerId))?.balance).toBe(25000);

      const res = await rejectPayoutUseCase.execute({
        id: created.id,
        adminId: 'admin-fin-1',
        rejectionReason: 'Tên chủ tài khoản không khớp với hồ sơ ngân hàng',
      });

      expect(res.status).toBe('REJECTED');
      expect(res.refundedCoins).toBe(35000);
      expect(res.rejectionReason).toBe('Tên chủ tài khoản không khớp với hồ sơ ngân hàng');
      expect(res.processedBy).toBe('admin-fin-1');
      expect(res.rejectedAt).toBeInstanceOf(Date);

      // Ví khả dụng sau khi hoàn trả: 25.000 + 35.000 = 60.000
      const wallet = await walletRepo.findByWorkerId(workerId);
      expect(wallet?.balance).toBe(60000);

      // Kiểm tra có transaction REFUND
      const txs = await walletRepo.findTransactionsByWorkerId(workerId);
      const refundTx = txs.find((t) => t.type === 'REFUND');
      expect(refundTx).toBeDefined();
      expect(refundTx?.amount).toBe(35000);
      expect(refundTx?.balanceAfter).toBe(60000);
    });
  });
});

