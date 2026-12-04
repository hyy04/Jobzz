import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { FastifyInstance } from 'fastify';
import { buildApp } from '../../../src/app';
import { InMemoryWalletRepository } from '../../../src/infra/repositories/in-memory-wallet.repository';
import { InMemoryWithdrawalRequestRepository } from '../../../src/infra/repositories/in-memory-withdrawal-request.repository';
import {
  createTestAuthConfig,
  loginTestAdmin,
  registerTestWorker,
  TestAuthSession,
} from '../../helpers/auth-test.helper';

describe('T006-WAW: Withdrawal HTTP API Endpoints Integration Test', () => {
  let app: FastifyInstance;
  let walletRepo: InMemoryWalletRepository;
  let withdrawalRepo: InMemoryWithdrawalRequestRepository;
  let admin: TestAuthSession;
  let worker: TestAuthSession;

  beforeEach(async () => {
    walletRepo = new InMemoryWalletRepository();
    withdrawalRepo = new InMemoryWithdrawalRequestRepository(walletRepo);
    walletRepo.setLockedBalanceProvider((wId) => withdrawalRepo.getLockedBalance(wId));

    app = buildApp({
      walletPort: walletRepo,
      withdrawalRequestRepository: withdrawalRepo,
      authConfig: createTestAuthConfig(),
    });
    await app.ready();
    admin = await loginTestAdmin(app);
    worker = await registerTestWorker(app, 'waw');
  });

  afterEach(async () => {
    await app.close();
  });

  describe('Worker Wallet & Withdrawal Endpoints', () => {
    it('GET /api/v1/worker/wallet: từ chối 401 nếu chưa đăng nhập và 403 nếu là ADMIN', async () => {
      const anonRes = await app.inject({ method: 'GET', url: '/api/v1/worker/wallet' });
      expect(anonRes.statusCode).toBe(401);
      expect(anonRes.json().error.code).toBe('AUTH_UNAUTHORIZED');

      const adminRes = await app.inject({ method: 'GET', url: '/api/v1/worker/wallet', headers: admin.headers });
      expect(adminRes.statusCode).toBe(403);
      expect(adminRes.json().error.code).toBe('UNAUTHORIZED_WORKER');
    });

    it('GET /api/v1/worker/wallet: trả về 200 với thông tin số dư và lịch sử giao dịch', async () => {
      await walletRepo.creditAtomic(worker.id, 50000, { description: 'Thưởng nhiệm vụ 1' });
      const res = await app.inject({ method: 'GET', url: '/api/v1/worker/wallet', headers: worker.headers });
      expect(res.statusCode).toBe(200);
      expect(res.json().data.balance).toBe(50000);
      expect(res.json().data.transactions.length).toBe(1);
    });

    it('POST /api/v1/worker/withdrawals: từ chối 400 nếu dữ liệu schema sai định dạng', async () => {
      const res = await app.inject({
        method: 'POST',
        url: '/api/v1/worker/withdrawals',
        headers: worker.headers,
        payload: { amount_coins: 5000, bank_name: 'V', account_number: '123ABC456', account_holder_name: 'A' },
      });
      expect(res.statusCode).toBe(400);
      expect(res.json().error.code).toBe('VALIDATION_ERROR');
    });

    it('POST /api/v1/worker/withdrawals: từ chối 400 nếu số dư ví không đủ', async () => {
      await walletRepo.creditAtomic(worker.id, 15000, { description: 'Có 15k Xu' });
      const res = await app.inject({
        method: 'POST',
        url: '/api/v1/worker/withdrawals',
        headers: worker.headers,
        payload: { amount_coins: 20000, bank_name: 'Techcombank', account_number: '1903456789', account_holder_name: 'NGUYEN VAN A' },
      });
      expect(res.statusCode).toBe(400);
      expect(res.json().error.code).toBe('INSUFFICIENT_WALLET_BALANCE');
    });

    it('POST /api/v1/worker/withdrawals: tạo lệnh rút tiền 201 thành công và tạm khóa Xu', async () => {
      await walletRepo.creditAtomic(worker.id, 50000, { description: 'Có 50k Xu' });
      const res = await app.inject({
        method: 'POST',
        url: '/api/v1/worker/withdrawals',
        headers: worker.headers,
        payload: { amount_coins: 20000, bank_name: 'MB Bank', account_number: '0987654321', account_holder_name: 'nguyen van a' },
      });
      expect(res.statusCode).toBe(201);
      expect(res.json().data.accountHolderName).toBe('NGUYEN VAN A');

      const walletRes = await app.inject({ method: 'GET', url: '/api/v1/worker/wallet', headers: worker.headers });
      expect(walletRes.json().data.balance).toBe(30000);
      expect(walletRes.json().data.lockedBalance).toBe(20000);
    });

    it('POST /api/v1/worker/withdrawals: từ chối 409 nếu worker đã có yêu cầu PENDING_PAYOUT', async () => {
      await walletRepo.creditAtomic(worker.id, 80000, { description: 'Có 80k Xu' });
      const payload = { amount_coins: 20000, bank_name: 'MB Bank', account_number: '0987654321', account_holder_name: 'nguyen van a' };
      await app.inject({ method: 'POST', url: '/api/v1/worker/withdrawals', headers: worker.headers, payload });
      const res = await app.inject({ method: 'POST', url: '/api/v1/worker/withdrawals', headers: worker.headers, payload });
      expect(res.statusCode).toBe(409);
      expect(res.json().error.code).toBe('PENDING_WITHDRAWAL_EXISTS');
    });

    it('GET /api/v1/worker/withdrawals: trả về 200 với danh sách lệnh rút tiền của worker', async () => {
      await walletRepo.creditAtomic(worker.id, 30000, { description: 'Nạp' });
      await app.inject({
        method: 'POST',
        url: '/api/v1/worker/withdrawals',
        headers: worker.headers,
        payload: { amount_coins: 15000, bank_name: 'ACB', account_number: '123456789', account_holder_name: 'TRAN VAN B' },
      });
      const res = await app.inject({ method: 'GET', url: '/api/v1/worker/withdrawals', headers: worker.headers });
      expect(res.statusCode).toBe(200);
      expect(res.json().data.length).toBe(1);
    });
  });

  describe('Admin Payout Hub Endpoints', () => {
    it('GET /api/v1/admin/withdrawals: từ chối 403 nếu không có quyền ADMIN', async () => {
      const res = await app.inject({ method: 'GET', url: '/api/v1/admin/withdrawals', headers: worker.headers });
      expect(res.statusCode).toBe(403);
    });

    it('GET /api/v1/admin/withdrawals: trả về 200 với danh sách phân trang cho Admin', async () => {
      const res = await app.inject({ method: 'GET', url: '/api/v1/admin/withdrawals?page=1&limit=10', headers: admin.headers });
      expect(res.statusCode).toBe(200);
      expect(Array.isArray(res.json().data.items)).toBe(true);
    });

    it('POST /api/v1/admin/withdrawals/:id/pay: xác nhận thanh toán thành công (PAID)', async () => {
      await walletRepo.creditAtomic(worker.id, 40000, { description: 'Có 40k Xu' });
      const createRes = await app.inject({
        method: 'POST',
        url: '/api/v1/worker/withdrawals',
        headers: worker.headers,
        payload: { amount_coins: 25000, bank_name: 'Techcombank', account_number: '190345678901', account_holder_name: 'LE HOANG C' },
      });
      const withdrawalId = createRes.json().data.id;

      const payRes = await app.inject({
        method: 'POST',
        url: `/api/v1/admin/withdrawals/${withdrawalId}/pay`,
        headers: admin.headers,
        payload: { payout_ref_code: 'VCB-FT-888999' },
      });
      expect(payRes.statusCode).toBe(200);
      expect(payRes.json().data.status).toBe('PAID');

      const payAgainRes = await app.inject({ method: 'POST', url: `/api/v1/admin/withdrawals/${withdrawalId}/pay`, headers: admin.headers });
      expect(payAgainRes.statusCode).toBe(409);
    });

    it('POST /api/v1/admin/withdrawals/:id/reject: từ chối và hoàn Xu về ví Worker (REJECTED)', async () => {
      await walletRepo.creditAtomic(worker.id, 50000, { description: 'Có 50k Xu' });
      const createRes = await app.inject({
        method: 'POST',
        url: '/api/v1/worker/withdrawals',
        headers: worker.headers,
        payload: { amount_coins: 30000, bank_name: 'VietinBank', account_number: '101010202020', account_holder_name: 'HOANG DUC D' },
      });
      const withdrawalId = createRes.json().data.id;

      const rejectShortRes = await app.inject({
        method: 'POST',
        url: `/api/v1/admin/withdrawals/${withdrawalId}/reject`,
        headers: admin.headers,
        payload: { rejection_reason: 'Ngắn' },
      });
      expect(rejectShortRes.statusCode).toBe(400);

      const rejectRes = await app.inject({
        method: 'POST',
        url: `/api/v1/admin/withdrawals/${withdrawalId}/reject`,
        headers: admin.headers,
        payload: { rejection_reason: 'Số tài khoản không tồn tại trên hệ thống NAPAS' },
      });
      expect(rejectRes.statusCode).toBe(200);
      expect(rejectRes.json().data.refundedCoins).toBe(30000);

      const walletRes = await app.inject({ method: 'GET', url: '/api/v1/worker/wallet', headers: worker.headers });
      expect(walletRes.json().data.balance).toBe(50000);
      expect(walletRes.json().data.lockedBalance).toBe(0);
    });
  });
});
