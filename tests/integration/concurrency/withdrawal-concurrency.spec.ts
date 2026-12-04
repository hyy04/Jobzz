import { describe, it, expect, beforeEach } from 'vitest';
import { InMemoryWalletRepository } from '../../../src/infra/repositories/in-memory-wallet.repository';
import { InMemoryWithdrawalRequestRepository } from '../../../src/infra/repositories/in-memory-withdrawal-request.repository';
import { CreateWithdrawalRequestUseCase } from '../../../src/usecase/create-withdrawal-request.usecase';
import { ProcessWithdrawalPayoutUseCase } from '../../../src/usecase/process-withdrawal-payout.usecase';
import { RejectWithdrawalPayoutUseCase } from '../../../src/usecase/reject-withdrawal-payout.usecase';
import {
  WithdrawalAlreadyProcessedError,
  PendingWithdrawalExistsError,
  InsufficientWalletBalanceError,
} from '../../../src/shared/errors/claim-errors';

describe('T005-WAW: Withdrawal Concurrency & Atomic Mutex Protection', () => {
  let walletRepo: InMemoryWalletRepository;
  let withdrawalRepo: InMemoryWithdrawalRequestRepository;
  let createWithdrawalUseCase: CreateWithdrawalRequestUseCase;
  let processPayoutUseCase: ProcessWithdrawalPayoutUseCase;
  let rejectPayoutUseCase: RejectWithdrawalPayoutUseCase;

  beforeEach(() => {
    walletRepo = new InMemoryWalletRepository();
    withdrawalRepo = new InMemoryWithdrawalRequestRepository(walletRepo);
    walletRepo.setLockedBalanceProvider((wId) => withdrawalRepo.getLockedBalance(wId));

    createWithdrawalUseCase = new CreateWithdrawalRequestUseCase(walletRepo, withdrawalRepo);
    processPayoutUseCase = new ProcessWithdrawalPayoutUseCase(withdrawalRepo);
    rejectPayoutUseCase = new RejectWithdrawalPayoutUseCase(withdrawalRepo);
  });

  it('T005.1: Concurrency Worker - Hai yêu cầu rút tiền gửi cùng lúc chỉ cho phép 1 lệnh thành công, số dư không bị âm', async () => {
    const workerId = 'worker-race-1';
    // Ví có 20.000 Xu
    await walletRepo.creditAtomic(workerId, 20000, { description: 'Số dư ban đầu' });

    // Gửi 2 yêu cầu rút 15.000 Xu cùng một thời điểm qua Promise.allSettled
    const [res1, res2] = await Promise.allSettled([
      createWithdrawalUseCase.execute({
        workerId,
        amountCoins: 15000,
        bankName: 'MB Bank',
        accountNumber: '111222333',
        accountHolderName: 'TRAN ANH',
      }),
      createWithdrawalUseCase.execute({
        workerId,
        amountCoins: 15000,
        bankName: 'Techcombank',
        accountNumber: '444555666',
        accountHolderName: 'TRAN ANH',
      }),
    ]);

    // Phải có đúng 1 lệnh fulfilled và 1 lệnh rejected
    const fulfilled = [res1, res2].filter((r) => r.status === 'fulfilled');
    const rejected = [res1, res2].filter((r) => r.status === 'rejected');

    expect(fulfilled.length).toBe(1);
    expect(rejected.length).toBe(1);

    const error = (rejected[0] as PromiseRejectedResult).reason;
    // Lỗi có thể là PendingWithdrawalExistsError hoặc InsufficientWalletBalanceError tùy thuộc race timing
    const isExpectedError =
      error instanceof PendingWithdrawalExistsError ||
      error instanceof InsufficientWalletBalanceError;
    expect(isExpectedError).toBe(true);

    // Số dư ví cuối cùng phải chính xác là 20.000 - 15.000 = 5.000 Xu (không âm)
    const wallet = await walletRepo.findByWorkerId(workerId);
    expect(wallet?.balance).toBe(5000);

    // Locked balance đúng 15.000 Xu
    const locked = await walletRepo.getLockedBalance(workerId);
    expect(locked).toBe(15000);
  });

  it('T005.2: Concurrency Admin - Hai Admin cùng lúc bấm xác nhận chuyển khoản cho 1 yêu cầu chỉ 1 người thành công', async () => {
    const workerId = 'worker-race-admin-pay';
    await walletRepo.creditAtomic(workerId, 50000, { description: 'Ban đầu' });
    const req = await createWithdrawalUseCase.execute({
      workerId,
      amountCoins: 20000,
      bankName: 'Vietcombank',
      accountNumber: '9876543210',
      accountHolderName: 'LE THI HOA',
    });

    const [admin1Res, admin2Res] = await Promise.allSettled([
      processPayoutUseCase.execute({ id: req.id, adminId: 'admin-01', payoutRefCode: 'REF-01' }),
      processPayoutUseCase.execute({ id: req.id, adminId: 'admin-02', payoutRefCode: 'REF-02' }),
    ]);

    const fulfilled = [admin1Res, admin2Res].filter((r) => r.status === 'fulfilled');
    const rejected = [admin1Res, admin2Res].filter((r) => r.status === 'rejected');

    expect(fulfilled.length).toBe(1);
    expect(rejected.length).toBe(1);

    const error = (rejected[0] as PromiseRejectedResult).reason;
    expect(error instanceof WithdrawalAlreadyProcessedError).toBe(true);

    // Trạng thái cuối cùng phải là PAID
    const savedReq = await withdrawalRepo.findById(req.id);
    expect(savedReq?.status.isPaid()).toBe(true);
  });

  it('T005.3: Concurrency Conflict - Một Admin pay và một Admin reject cùng lúc cho 1 yêu cầu', async () => {
    const workerId = 'worker-race-admin-conflict';
    await walletRepo.creditAtomic(workerId, 30000, { description: 'Ban đầu' });
    const req = await createWithdrawalUseCase.execute({
      workerId,
      amountCoins: 18000,
      bankName: 'ACB',
      accountNumber: '888999111',
      accountHolderName: 'VU VAN HAI',
    });

    // Ví sau khi đặt lệnh còn 12.000 Xu
    expect((await walletRepo.findByWorkerId(workerId))?.balance).toBe(12000);

    const [payRes, rejectRes] = await Promise.allSettled([
      processPayoutUseCase.execute({ id: req.id, adminId: 'admin-pay', payoutRefCode: 'REF-PAY' }),
      rejectPayoutUseCase.execute({
        id: req.id,
        adminId: 'admin-reject',
        rejectionReason: 'Tài khoản ngân hàng không tồn tại trên hệ thống',
      }),
    ]);

    const fulfilled = [payRes, rejectRes].filter((r) => r.status === 'fulfilled');
    const rejected = [payRes, rejectRes].filter((r) => r.status === 'rejected');

    expect(fulfilled.length).toBe(1);
    expect(rejected.length).toBe(1);

    const error = (rejected[0] as PromiseRejectedResult).reason;
    expect(error instanceof WithdrawalAlreadyProcessedError).toBe(true);

    const savedReq = await withdrawalRepo.findById(req.id);
    const finalWallet = await walletRepo.findByWorkerId(workerId);

    if (savedReq?.status.isPaid()) {
      // Nếu pay thắng: ví vẫn còn 12.000 Xu
      expect(finalWallet?.balance).toBe(12000);
      expect(savedReq.processedBy).toBe('admin-pay');
    } else {
      // Nếu reject thắng: ví được hoàn lại 18.000 Xu thành 30.000 Xu
      expect(finalWallet?.balance).toBe(30000);
      expect(savedReq?.processedBy).toBe('admin-reject');
    }
  });
});

