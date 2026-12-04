import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { FastifyInstance } from 'fastify';
import { buildApp } from '../../../src/app';
import { InMemoryTaskRepository } from '../../../src/infra/repositories/in-memory-task.repository';
import { InMemoryTaskClaimRepository } from '../../../src/infra/repositories/in-memory-task-claim.repository';
import { FreelanceTask } from '../../../src/domain/entities/freelance-task.entity';
import { RewardCoins } from '../../../src/domain/value-objects/reward-coins.vo';
import { Quota } from '../../../src/domain/value-objects/quota.vo';
import { StepInstruction } from '../../../src/domain/value-objects/step-instruction.vo';
import { ProofRequirement } from '../../../src/domain/value-objects/proof-requirement.vo';
import {
  createTestAuthConfig,
  loginTestAdmin,
  registerTestWorker,
  TestAuthSession,
} from '../../helpers/auth-test.helper';

describe('Browse & Claim API Integration Tests (Fastify REST Endpoints)', () => {
  let app: FastifyInstance;
  let taskRepo: InMemoryTaskRepository;
  let claimRepo: InMemoryTaskClaimRepository;
  let admin: TestAuthSession;
  let worker1: TestAuthSession;
  let worker2: TestAuthSession;

  const createTestTask = (id: string, quota = 5, reward = 3000, creatorId = 'admin-01') => {
    const task = FreelanceTask.createDraft({
      id,
      creatorId,
      title: `Nhiệm vụ kiểm thử API ${id}`,
      description: 'Mô tả chi tiết nhiệm vụ kiểm thử API với độ dài hợp lệ hơn 20 ký tự',
      category: 'APP_INSTALL',
      rewardCoins: RewardCoins.create(reward),
      quota: Quota.create(quota),
      steps: [StepInstruction.create(1, 'Cài đặt ứng dụng từ cửa hàng chính thức', 'https://jobzz.vn/app', 'https://jobzz.vn/img1.png')],
      proofRequirements: [ProofRequirement.create({ id: 'p1', proofType: 'TEXT', title: 'Tên tài khoản người dùng', description: 'Nhập tên tài khoản vừa đăng ký trên ứng dụng' })],
      executionTimeMinutes: 30,
      autoApprovalDays: 3,
    });
    task.publish();
    return task;
  };

  beforeEach(async () => {
    taskRepo = new InMemoryTaskRepository(false);
    claimRepo = new InMemoryTaskClaimRepository();

    app = buildApp({
      taskRepository: taskRepo,
      taskClaimRepository: claimRepo,
      authConfig: createTestAuthConfig(),
    });
    await app.ready();
    admin = await loginTestAdmin(app);
    worker1 = await registerTestWorker(app, 'bct1');
    worker2 = await registerTestWorker(app, 'bct2');
  });

  afterEach(async () => {
    await app.close();
  });

  describe('GET /api/v1/public/tasks (REQ-BCT-001..005)', () => {
    it('trả về 200 với danh sách nhiệm vụ ACTIVE còn suất', async () => {
      await taskRepo.save(createTestTask('task-api-01', 5, 2000));
      const res = await app.inject({ method: 'GET', url: '/api/v1/public/tasks' });
      expect(res.statusCode).toBe(200);
      expect(res.json().data[0].remaining_quota).toBe(5);
    });

    it('từ chối tham số truy vấn sai định dạng với HTTP 400 (REQ-BCT-004)', async () => {
      const res = await app.inject({ method: 'GET', url: '/api/v1/public/tasks?limit=200' });
      expect(res.statusCode).toBe(400);
      expect(res.json().error.code).toBe('VALIDATION_ERROR');
    });
  });

  describe('GET /api/v1/public/tasks/:id (REQ-BCT-006..008)', () => {
    it('trả về 200 với thông tin chi tiết nhiệm vụ và hình ảnh các bước', async () => {
      await taskRepo.save(createTestTask('task-detail-api', 5, 5000));
      const res = await app.inject({ method: 'GET', url: '/api/v1/public/tasks/task-detail-api' });
      expect(res.statusCode).toBe(200);
      expect(res.json().data.steps[0].image_url).toBe('https://jobzz.vn/img1.png');
    });

    it('trả về 404 khi nhiệm vụ không tồn tại (REQ-BCT-007)', async () => {
      const res = await app.inject({ method: 'GET', url: '/api/v1/public/tasks/not-found-id' });
      expect(res.statusCode).toBe(404);
      expect(res.json().error.code).toBe('TASK_NOT_FOUND');
    });
  });

  describe('POST /api/v1/tasks/:id/claim (REQ-BCT-009..014)', () => {
    it('cho phép Worker nhận việc giữ slot thành công với HTTP 201 Created', async () => {
      await taskRepo.save(createTestTask('task-claim-slot', 2, 2000, admin.id));
      const res = await app.inject({ method: 'POST', url: '/api/v1/tasks/task-claim-slot/claim', headers: worker1.headers });
      expect(res.statusCode).toBe(201);
      expect(res.json().data.status).toBe('IN_PROGRESS');
    });

    it('từ chối khi vai trò không phải WORKER với HTTP 403 (REQ-BCT-013)', async () => {
      await taskRepo.save(createTestTask('task-claim-slot-2'));
      const res = await app.inject({ method: 'POST', url: '/api/v1/tasks/task-claim-slot-2/claim', headers: admin.headers });
      expect(res.statusCode).toBe(403);
      expect(res.json().error.code).toBe('UNAUTHORIZED_WORKER');
    });

    it('chống tự gian lận Anti-Self-Dealing với HTTP 403 (REQ-BCT-011)', async () => {
      await taskRepo.save(createTestTask('task-self-api', 5, 2000, worker1.id));
      const res = await app.inject({ method: 'POST', url: '/api/v1/tasks/task-self-api/claim', headers: worker1.headers });
      expect(res.statusCode).toBe(403);
      expect(res.json().error.code).toBe('EMPLOYER_CANNOT_CLAIM_OWN_TASK');
    });

    it('từ chối nhận việc trùng lặp với HTTP 409 (REQ-BCT-012)', async () => {
      await taskRepo.save(createTestTask('task-dup-api', 5));
      await app.inject({ method: 'POST', url: '/api/v1/tasks/task-dup-api/claim', headers: worker1.headers });
      const res2 = await app.inject({ method: 'POST', url: '/api/v1/tasks/task-dup-api/claim', headers: worker1.headers });
      expect(res2.statusCode).toBe(409);
      expect(res2.json().error.code).toBe('WORKER_ALREADY_CLAIMED_TASK');
    });

    it('từ chối khi nhiệm vụ đã hết suất với HTTP 409 (REQ-BCT-010)', async () => {
      await taskRepo.save(createTestTask('task-quota-full', 1));
      await app.inject({ method: 'POST', url: '/api/v1/tasks/task-quota-full/claim', headers: worker1.headers });
      const res = await app.inject({ method: 'POST', url: '/api/v1/tasks/task-quota-full/claim', headers: worker2.headers });
      expect(res.statusCode).toBe(409);
      expect(res.json().error.code).toBe('TASK_QUOTA_EXHAUSTED');
    });
  });

  describe('POST /api/v1/tasks/:id/claims/cancel & GET /my-claim (REQ-BCT-015..016)', () => {
    it('cho phép Worker hủy nhận việc và hoàn trả slot thành công', async () => {
      await taskRepo.save(createTestTask('task-cancel-api', 1));
      await app.inject({ method: 'POST', url: '/api/v1/tasks/task-cancel-api/claim', headers: worker1.headers });

      const myClaimRes = await app.inject({ method: 'GET', url: '/api/v1/tasks/task-cancel-api/my-claim', headers: worker1.headers });
      expect(myClaimRes.statusCode).toBe(200);
      expect(myClaimRes.json().data.status).toBe('IN_PROGRESS');

      const cancelRes = await app.inject({ method: 'POST', url: '/api/v1/tasks/task-cancel-api/claims/cancel', headers: worker1.headers });
      expect(cancelRes.statusCode).toBe(200);
      expect(cancelRes.json().data.status).toBe('CANCELED');

      const newClaimRes = await app.inject({ method: 'POST', url: '/api/v1/tasks/task-cancel-api/claim', headers: worker2.headers });
      expect(newClaimRes.statusCode).toBe(201);
    });

    it('GET /api/v1/worker/claims trả về danh sách việc đã nhận + lọc theo trạng thái và cô lập theo Worker', async () => {
      await taskRepo.save(createTestTask('task-my-1', 5, 2500));
      await taskRepo.save(createTestTask('task-my-2', 5, 4000));

      // Guest bị từ chối 401; Admin bị từ chối 403
      expect((await app.inject({ method: 'GET', url: '/api/v1/worker/claims' })).statusCode).toBe(401);
      expect((await app.inject({ method: 'GET', url: '/api/v1/worker/claims', headers: admin.headers })).statusCode).toBe(403);

      // Worker 1 nhận 2 việc, hủy 1 việc; Worker 2 nhận 1 việc
      await app.inject({ method: 'POST', url: '/api/v1/tasks/task-my-1/claim', headers: worker1.headers });
      await app.inject({ method: 'POST', url: '/api/v1/tasks/task-my-2/claim', headers: worker1.headers });
      await app.inject({ method: 'POST', url: '/api/v1/tasks/task-my-2/claims/cancel', headers: worker1.headers });
      await app.inject({ method: 'POST', url: '/api/v1/tasks/task-my-1/claim', headers: worker2.headers });

      const allRes = await app.inject({ method: 'GET', url: '/api/v1/worker/claims', headers: worker1.headers });
      expect(allRes.statusCode).toBe(200);
      const allData = allRes.json().data;
      expect(allData.summary.total).toBe(2);
      expect(allData.summary.in_progress).toBe(1);
      expect(allData.summary.canceled_or_expired).toBe(1);
      expect(allData.items).toHaveLength(2);

      const inProgressRes = await app.inject({
        method: 'GET',
        url: '/api/v1/worker/claims?status=IN_PROGRESS',
        headers: worker1.headers,
      });
      expect(inProgressRes.statusCode).toBe(200);
      expect(inProgressRes.json().data.items).toHaveLength(1);
      expect(inProgressRes.json().data.items[0].task_id).toBe('task-my-1');
    });
  });
});
