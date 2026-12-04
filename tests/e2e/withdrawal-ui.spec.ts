import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { FastifyInstance } from 'fastify';
import { buildApp } from '../../src/app';
import { InMemoryWalletRepository } from '../../src/infra/repositories/in-memory-wallet.repository';
import { InMemoryWithdrawalRequestRepository } from '../../src/infra/repositories/in-memory-withdrawal-request.repository';
import {
  createTestAuthConfig,
  loginTestAdmin,
  registerTestWorker,
  TestAuthSession,
} from '../helpers/auth-test.helper';

describe('T007-WAW: Worker Wallet & Admin Payouts Web UI & Full E2E Flow', () => {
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
    worker = await registerTestWorker(app, 'wawe2e');
  });

  afterEach(async () => {
    await app.close();
  });

  it('T007.1: Phục vụ đúng HTML tách biệt (/ cho Worker Wallet, /admin cho Admin Payouts) và JS modules', async () => {
    const workerHtml = (await app.inject({ method: 'GET', url: '/' })).body;
    expect(workerHtml).toContain('nav-tab-wallet');
    expect(workerHtml).toContain('view-wallet');
    expect(workerHtml).toContain('worker-wallet-container');
    expect(workerHtml).not.toContain('admin-payouts-container');

    const adminHtml = (await app.inject({ method: 'GET', url: '/admin' })).body;
    expect(adminHtml).toContain('nav-tab-payouts');
    expect(adminHtml).toContain('view-payouts');
    expect(adminHtml).toContain('admin-payouts-container');

    for (const url of ['/public/js/components/worker-wallet-tab.js', '/public/js/components/admin-payouts-tab.js', '/public/js/api.js', '/public/js/app.js']) {
      const res = await app.inject({ method: 'GET', url });
      expect(res.statusCode).toBe(200);
      expect(res.headers['content-type']).toContain('application/javascript');
    }
  });

  it('T007.2: Kịch bản Full E2E: Worker nạp Xu -> Rút tiền -> Admin PAID -> Rút tiếp -> Admin REJECTED & Hoàn Xu', async () => {
    await walletRepo.creditAtomic(worker.id, 100000, { description: 'Duyệt bài nộp nhiệm vụ Cài App Jobzz #1' });

    const createReqRes1 = await app.inject({
      method: 'POST',
      url: '/api/v1/worker/withdrawals',
      headers: worker.headers,
      payload: { amount_coins: 35000, bank_name: 'MB Bank', account_number: '0987654321', account_holder_name: 'NGUYEN VAN E2E' },
    });
    expect(createReqRes1.statusCode).toBe(201);
    const req1 = createReqRes1.json().data;

    const duplicateRes = await app.inject({
      method: 'POST',
      url: '/api/v1/worker/withdrawals',
      headers: worker.headers,
      payload: { amount_coins: 20000, bank_name: 'Vietcombank', account_number: '1234567890', account_holder_name: 'NGUYEN VAN E2E' },
    });
    expect(duplicateRes.statusCode).toBe(409);

    const payRes = await app.inject({
      method: 'POST',
      url: `/api/v1/admin/withdrawals/${req1.id}/pay`,
      headers: admin.headers,
      payload: { payout_ref_code: 'MB-FT-20261124-998877' },
    });
    expect(payRes.statusCode).toBe(200);
    expect(payRes.json().data.status).toBe('PAID');

    const createReqRes2 = await app.inject({
      method: 'POST',
      url: '/api/v1/worker/withdrawals',
      headers: worker.headers,
      payload: { amount_coins: 25000, bank_name: 'Techcombank', account_number: '190345678999', account_holder_name: 'NGUYEN VAN E2E' },
    });
    expect(createReqRes2.statusCode).toBe(201);
    const req2 = createReqRes2.json().data;

    const rejectRes = await app.inject({
      method: 'POST',
      url: `/api/v1/admin/withdrawals/${req2.id}/reject`,
      headers: admin.headers,
      payload: { rejection_reason: 'Tài khoản Techcombank không hợp lệ hoặc đã bị khóa thẻ' },
    });
    expect(rejectRes.statusCode).toBe(200);
    expect(rejectRes.json().data.refundedCoins).toBe(25000);

    const walletFinal = (await app.inject({ method: 'GET', url: '/api/v1/worker/wallet', headers: worker.headers })).json().data;
    expect(walletFinal.balance).toBe(65000);
    expect(walletFinal.lockedBalance).toBe(0);
    expect(walletFinal.totalWithdrawn).toBe(35000);
  });
});
