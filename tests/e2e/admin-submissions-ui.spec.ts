import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { FastifyInstance } from 'fastify';
import { buildApp } from '../../src/app';
import { InMemoryTaskRepository } from '../../src/infra/repositories/in-memory-task.repository';
import { InMemoryTaskClaimRepository } from '../../src/infra/repositories/in-memory-task-claim.repository';
import { InMemoryWalletRepository } from '../../src/infra/repositories/in-memory-wallet.repository';
import { FreelanceTask } from '../../src/domain/entities/freelance-task.entity';
import { TaskClaim } from '../../src/domain/entities/task-claim.entity';
import { SubmittedProofItem } from '../../src/domain/value-objects/submitted-proof.vo';
import { RewardCoins } from '../../src/domain/value-objects/reward-coins.vo';
import { Quota } from '../../src/domain/value-objects/quota.vo';
import { StepInstruction } from '../../src/domain/value-objects/step-instruction.vo';
import { ProofRequirement } from '../../src/domain/value-objects/proof-requirement.vo';
import {
  createTestAuthConfig,
  loginTestAdmin,
  TestAuthSession,
} from '../helpers/auth-test.helper';

describe('Admin Submissions Review Web UI & Full E2E Flow (REQ-RTS-019..023)', () => {
  let app: FastifyInstance;
  let taskRepo: InMemoryTaskRepository;
  let claimRepo: InMemoryTaskClaimRepository;
  let walletRepo: InMemoryWalletRepository;
  let admin: TestAuthSession;

  beforeEach(async () => {
    taskRepo = new InMemoryTaskRepository(false);
    claimRepo = new InMemoryTaskClaimRepository();
    walletRepo = new InMemoryWalletRepository();

    app = buildApp({
      taskRepository: taskRepo,
      taskClaimRepository: claimRepo,
      walletPort: walletRepo,
      authConfig: createTestAuthConfig(),
    });
    await app.ready();
    admin = await loginTestAdmin(app);
  });

  afterEach(async () => {
    await app.close();
  });

  it('phục vụ đúng HTML /admin và các JavaScript modules cho tính năng duyệt bài nộp của Admin', async () => {
    const htmlRes = await app.inject({ method: 'GET', url: '/admin' });
    expect(htmlRes.statusCode).toBe(200);
    const html = htmlRes.body;
    expect(html).toContain('nav-tab-submissions');
    expect(html).toContain('view-submissions');
    expect(html).toContain('admin-submissions-container');
    expect(html).toContain('lightbox-modal-container');

    const modules = [
      '/public/js/components/admin-submissions-tab.js',
      '/public/js/components/submission-review-modal.js',
      '/public/js/components/image-lightbox-modal.js',
    ];
    for (const url of modules) {
      const res = await app.inject({ method: 'GET', url });
      expect(res.statusCode).toBe(200);
      expect(res.headers['content-type']).toContain('application/javascript');
    }
  });

  it('hoàn thành toàn bộ luồng E2E Phê duyệt: Nộp bài -> Admin xem -> Duyệt -> Cộng Xu -> Đóng task COMPLETED', async () => {
    const task = FreelanceTask.createDraft({
      id: 'task-e2e-review-01',
      creatorId: admin.id,
      title: 'Tải ứng dụng và đánh giá 5 sao nhận thưởng ngay',
      description: 'Mô tả chi tiết các bước cần thực hiện để nhận thưởng',
      category: 'APP_INSTALL',
      rewardCoins: RewardCoins.create(1000),
      quota: Quota.create(1),
      steps: [StepInstruction.create(1, 'Cài đặt ứng dụng')],
      proofRequirements: [ProofRequirement.create({ id: 'req-proof-screen', title: 'Ảnh chụp màn hình', description: 'Ảnh rõ nét chứng minh hoàn thành', proofType: 'SCREENSHOT_IMAGE', isRequired: true })],
      executionTimeMinutes: 60,
      autoApprovalDays: 3,
    });
    task.publish();
    await taskRepo.save(task);

    const claim = TaskClaim.create({ id: 'claim-e2e-01', taskId: task.getId(), workerId: 'worker-hero-01', executionTimeMinutes: 60 });
    claim.submit([SubmittedProofItem.create({ requirementId: 'req-proof-screen', proofType: 'SCREENSHOT_IMAGE', value: 'https://example.com/uploads/proofs/proof-hero.png' })], new Date());
    await claimRepo.save(claim);

    const listRes = await app.inject({ method: 'GET', url: '/api/v1/admin/submissions', headers: admin.headers });
    expect(listRes.statusCode).toBe(200);
    expect(listRes.json().data.length).toBe(1);

    const detailsRes = await app.inject({ method: 'GET', url: '/api/v1/admin/submissions/claim-e2e-01', headers: admin.headers });
    expect(detailsRes.statusCode).toBe(200);

    const approveRes = await app.inject({ method: 'POST', url: '/api/v1/admin/submissions/claim-e2e-01/approve', headers: admin.headers });
    expect(approveRes.statusCode).toBe(200);
    expect(approveRes.json().data.task_status).toBe('COMPLETED');
    expect((await walletRepo.findByWorkerId('worker-hero-01'))?.balance).toBe(1000);
  });

  it('hoàn thành toàn bộ luồng E2E Từ chối: Nộp bài -> Admin từ chối -> Giải phóng slot', async () => {
    const task = FreelanceTask.createDraft({
      id: 'task-e2e-reject-01',
      creatorId: admin.id,
      title: 'Tải ứng dụng và đánh giá',
      description: 'Mô tả chi tiết các bước cần thực hiện',
      category: 'APP_INSTALL',
      rewardCoins: RewardCoins.create(500),
      quota: Quota.create(1),
      steps: [StepInstruction.create(1, 'Cài đặt ứng dụng từ cửa hàng')],
      proofRequirements: [ProofRequirement.create({ id: 'req-screen', title: 'Ảnh chụp màn hình', description: 'Ảnh rõ nét', proofType: 'SCREENSHOT_IMAGE', isRequired: true })],
      executionTimeMinutes: 60,
      autoApprovalDays: 3,
    });
    task.publish();
    await taskRepo.save(task);

    const claim1 = TaskClaim.create({ id: 'claim-worker-1', taskId: task.getId(), workerId: 'worker-lazy', executionTimeMinutes: 60 });
    claim1.submit([], new Date());
    await claimRepo.save(claim1);

    const rejectRes = await app.inject({
      method: 'POST',
      url: '/api/v1/admin/submissions/claim-worker-1/reject',
      headers: admin.headers,
      payload: { rejection_reason: 'Ảnh chụp màn hình quá mờ, không thấy tài khoản đánh giá.' },
    });
    expect(rejectRes.statusCode).toBe(200);
    expect(rejectRes.json().data.status).toBe('REJECTED');

    const remainingQuota =
      task.getQuota().getValue() -
      ((await claimRepo.countActiveClaims(task.getId(), new Date())) +
        (await claimRepo.countSubmittedClaims(task.getId())) +
        (await claimRepo.countApprovedClaims(task.getId())));
    expect(remainingQuota).toBe(1);
  });
});
