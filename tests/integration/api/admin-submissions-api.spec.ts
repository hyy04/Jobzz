import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { FastifyInstance } from 'fastify';
import { buildApp } from '../../../src/app';
import { InMemoryTaskRepository } from '../../../src/infra/repositories/in-memory-task.repository';
import { InMemoryTaskClaimRepository } from '../../../src/infra/repositories/in-memory-task-claim.repository';
import { InMemoryWalletRepository } from '../../../src/infra/repositories/in-memory-wallet.repository';
import { FreelanceTask } from '../../../src/domain/entities/freelance-task.entity';
import { TaskClaim } from '../../../src/domain/entities/task-claim.entity';
import { SubmittedProofItem } from '../../../src/domain/value-objects/submitted-proof.vo';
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

describe('Admin Submissions Review REST API Integration (T006-RTS)', () => {
  let app: FastifyInstance;
  let taskRepo: InMemoryTaskRepository;
  let claimRepo: InMemoryTaskClaimRepository;
  let walletRepo: InMemoryWalletRepository;
  let admin: TestAuthSession;
  let worker: TestAuthSession;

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
    worker = await registerTestWorker(app, 'rts');
  });

  afterEach(async () => {
    await app.close();
  });

  const setupSampleTaskAndSubmission = async () => {
    const task = FreelanceTask.createDraft({
      id: 'task-api-01',
      creatorId: admin.id,
      title: 'Tải app và đánh giá 5 sao ứng dụng',
      description: 'Mô tả chi tiết việc cần làm để nhận thưởng',
      category: 'APP_INSTALL',
      rewardCoins: RewardCoins.create(500),
      quota: Quota.create(5),
      steps: [StepInstruction.create(1, 'Làm theo hướng dẫn')],
      proofRequirements: [ProofRequirement.create({ id: 'req-screen', title: 'Ảnh bằng chứng', description: 'Chụp ảnh màn hình hoàn thành', proofType: 'SCREENSHOT_IMAGE', isRequired: true })],
      executionTimeMinutes: 60,
      autoApprovalDays: 3,
    });
    task.publish();
    await taskRepo.save(task);

    const claim = TaskClaim.create({ id: 'claim-api-01', taskId: task.getId(), workerId: worker.id, executionTimeMinutes: 60 });
    claim.submit([SubmittedProofItem.create({ requirementId: 'req-screen', proofType: 'SCREENSHOT_IMAGE', value: 'https://example.com/uploads/proofs/proof-123.png' })], new Date());
    await claimRepo.save(claim);
    return { task, claim };
  };

  describe('GET /api/v1/admin/submissions', () => {
    it('trả về 200 OK và danh sách bài nộp SUBMITTED khi gọi với quyền ADMIN', async () => {
      await setupSampleTaskAndSubmission();
      const response = await app.inject({ method: 'GET', url: '/api/v1/admin/submissions?page=1&limit=10', headers: admin.headers });
      expect(response.statusCode).toBe(200);
      expect(response.json().data[0].claim_id).toBe('claim-api-01');
    });

    it('trả về 403 Forbidden khi người dùng không phải là ADMIN', async () => {
      const response = await app.inject({ method: 'GET', url: '/api/v1/admin/submissions', headers: worker.headers });
      expect(response.statusCode).toBe(403);
      expect(response.json().error.code).toBe('FORBIDDEN');
    });
  });

  describe('GET /api/v1/admin/submissions/:claimId', () => {
    it('trả về 200 OK và chi tiết bài nộp kèm danh sách bằng chứng', async () => {
      await setupSampleTaskAndSubmission();
      const response = await app.inject({ method: 'GET', url: '/api/v1/admin/submissions/claim-api-01', headers: admin.headers });
      expect(response.statusCode).toBe(200);
      expect(response.json().data.submitted_proofs[0].value).toContain('proof-123.png');
    });

    it('trả về 404 Not Found khi claimId không tồn tại', async () => {
      const response = await app.inject({ method: 'GET', url: '/api/v1/admin/submissions/non-existent-claim', headers: admin.headers });
      expect(response.statusCode).toBe(404);
      expect(response.json().error.code).toBe('SUBMISSION_NOT_FOUND');
    });
  });

  describe('POST /api/v1/admin/submissions/:claimId/approve', () => {
    it('phê duyệt bài nộp thành công: cộng Xu ví Worker và trả về 200 OK', async () => {
      await setupSampleTaskAndSubmission();
      const response = await app.inject({ method: 'POST', url: '/api/v1/admin/submissions/claim-api-01/approve', headers: admin.headers });
      expect(response.statusCode).toBe(200);
      expect(response.json().data.worker_new_balance).toBe(500);
      expect((await walletRepo.findByWorkerId(worker.id))?.balance).toBe(500);
    });

    it('trả về 409 Conflict khi cố tình duyệt lại bài nộp đã duyệt', async () => {
      await setupSampleTaskAndSubmission();
      await app.inject({ method: 'POST', url: '/api/v1/admin/submissions/claim-api-01/approve', headers: admin.headers });
      const response2 = await app.inject({ method: 'POST', url: '/api/v1/admin/submissions/claim-api-01/approve', headers: admin.headers });
      expect(response2.statusCode).toBe(409);
      expect(response2.json().error.code).toBe('CLAIM_ALREADY_REVIEWED');
    });
  });

  describe('POST /api/v1/admin/submissions/:claimId/reject', () => {
    it('từ chối bài nộp thành công với lý do hợp lệ và trả về 200 OK', async () => {
      await setupSampleTaskAndSubmission();
      const response = await app.inject({
        method: 'POST',
        url: '/api/v1/admin/submissions/claim-api-01/reject',
        headers: admin.headers,
        payload: { rejection_reason: 'Ảnh chụp màn hình mờ, không thấy tài khoản đánh giá.' },
      });
      expect(response.statusCode).toBe(200);
      expect(response.json().data.status).toBe('REJECTED');
    });

    it('trả về 400 Bad Request khi lý do từ chối dưới 10 ký tự', async () => {
      await setupSampleTaskAndSubmission();
      const response = await app.inject({
        method: 'POST',
        url: '/api/v1/admin/submissions/claim-api-01/reject',
        headers: admin.headers,
        payload: { rejection_reason: 'Sai ảnh' },
      });
      expect(response.statusCode).toBe(400);
      expect(response.json().error.code).toBe('VALIDATION_ERROR');
    });
  });
});
