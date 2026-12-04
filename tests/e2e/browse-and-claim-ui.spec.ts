import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { FastifyInstance } from 'fastify';
import { buildApp } from '../../src/app';
import { InMemoryTaskRepository } from '../../src/infra/repositories/in-memory-task.repository';
import { InMemoryTaskClaimRepository } from '../../src/infra/repositories/in-memory-task-claim.repository';
import { FreelanceTask } from '../../src/domain/entities/freelance-task.entity';
import { RewardCoins } from '../../src/domain/value-objects/reward-coins.vo';
import { Quota } from '../../src/domain/value-objects/quota.vo';
import { StepInstruction } from '../../src/domain/value-objects/step-instruction.vo';
import { ProofRequirement } from '../../src/domain/value-objects/proof-requirement.vo';
import {
  createTestAuthConfig,
  registerTestWorker,
  TestAuthSession,
} from '../helpers/auth-test.helper';

describe('Worker Web Marketplace & Claim Slot E2E Flow (REQ-BCT-018..021)', () => {
  let app: FastifyInstance;
  let taskRepo: InMemoryTaskRepository;
  let claimRepo: InMemoryTaskClaimRepository;
  let worker1: TestAuthSession;
  let worker2: TestAuthSession;

  beforeEach(async () => {
    taskRepo = new InMemoryTaskRepository(false);
    claimRepo = new InMemoryTaskClaimRepository();

    app = buildApp({
      taskRepository: taskRepo,
      taskClaimRepository: claimRepo,
      authConfig: createTestAuthConfig(),
    });
    await app.ready();
    worker1 = await registerTestWorker(app, 'bcte2e1');
    worker2 = await registerTestWorker(app, 'bcte2e2');
  });

  afterEach(async () => {
    await app.close();
  });

  it('phục vụ trang chủ (/) với đầy đủ giao diện Worker Marketplace và không chứa khu vực Admin (REQ-BCT-018, REQ-AUTH-020)', async () => {
    const res = await app.inject({ method: 'GET', url: '/' });
    expect(res.statusCode).toBe(200);
    const html = res.body;

    expect(html).toContain('id="nav-tab-worker"');
    expect(html).toContain('id="nav-tab-my-claims"');
    expect(html).toContain('id="nav-tab-wallet"');
    expect(html).toContain('id="view-worker"');
    expect(html).toContain('id="view-my-claims"');
    expect(html).toContain('id="worker-marketplace-container"');
    expect(html).toContain('id="worker-my-claims-container"');
    expect(html).toContain('id="navbar-auth-controls"');
    expect(html).not.toContain('dev-role-select');
  });

  it('phục vụ đúng các tệp JavaScript module của giao diện Người làm', async () => {
    const modules = [
      '/public/js/components/worker-marketplace.js',
      '/public/js/components/worker-my-claims-tab.js',
      '/public/js/components/task-claim-modal.js',
      '/public/js/components/countdown-timer.js',
    ];
    for (const url of modules) {
      const res = await app.inject({ method: 'GET', url });
      expect(res.statusCode).toBe(200);
      expect(res.headers['content-type']).toContain('application/javascript');
    }
  });

  it('hoàn thành toàn bộ luồng E2E: Duyệt việc -> Nhận việc -> Đếm ngược -> Hủy hoàn trả slot -> Worker khác nhận lại', async () => {
    const task = FreelanceTask.createDraft({
      id: 'task-e2e-bct',
      creatorId: 'admin-corp',
      title: 'Tải và đăng ký ứng dụng ngân hàng số',
      description: 'Cài đặt app từ cửa hàng chính thức và xác thực tài khoản để nhận Xu',
      category: 'APP_INSTALL',
      rewardCoins: RewardCoins.create(5000),
      quota: Quota.create(1),
      steps: [StepInstruction.create(1, 'Cài đặt ứng dụng từ cửa hàng chính thức', 'https://jobzz.vn/app', 'https://jobzz.vn/images/step1.png')],
      proofRequirements: [ProofRequirement.create({ id: 'p1', proofType: 'SCREENSHOT_IMAGE', title: 'Ảnh chụp màn hình trang chủ', description: 'Chụp rõ màn hình sau khi hoàn tất đăng nhập' })],
      executionTimeMinutes: 45,
      autoApprovalDays: 3,
    });
    task.publish();
    await taskRepo.save(task);

    const browseRes = await app.inject({ method: 'GET', url: '/api/v1/public/tasks?category=APP_INSTALL' });
    expect(browseRes.statusCode).toBe(200);
    expect(browseRes.json().data[0].remaining_quota).toBe(1);

    const claimRes = await app.inject({ method: 'POST', url: '/api/v1/tasks/task-e2e-bct/claim', headers: worker1.headers });
    expect(claimRes.statusCode).toBe(201);

    const worker2Claim = await app.inject({ method: 'POST', url: '/api/v1/tasks/task-e2e-bct/claim', headers: worker2.headers });
    expect(worker2Claim.statusCode).toBe(409);

    const myClaimRes = await app.inject({ method: 'GET', url: '/api/v1/tasks/task-e2e-bct/my-claim', headers: worker1.headers });
    expect(myClaimRes.statusCode).toBe(200);

    const cancelRes = await app.inject({ method: 'POST', url: '/api/v1/tasks/task-e2e-bct/claims/cancel', headers: worker1.headers });
    expect(cancelRes.statusCode).toBe(200);

    const worker2Retry = await app.inject({ method: 'POST', url: '/api/v1/tasks/task-e2e-bct/claim', headers: worker2.headers });
    expect(worker2Retry.statusCode).toBe(201);
    expect(worker2Retry.json().data.worker_id).toBe(worker2.id);
  });
});
