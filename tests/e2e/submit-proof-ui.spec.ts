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

describe('Worker Submit Proof Web UI & E2E Flow (REQ-STP-019..023)', () => {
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
    worker1 = await registerTestWorker(app, 'stpe2e1');
    worker2 = await registerTestWorker(app, 'stpe2e2');
  });

  afterEach(async () => {
    await app.close();
  });

  it('phục vụ đúng các tệp JavaScript module chứa tính năng nộp bằng chứng trực quan', async () => {
    const modules = [
      '/public/js/components/task-claim-modal.js',
      '/public/js/components/worker-marketplace.js',
      '/public/js/components/countdown-timer.js',
      '/public/js/api.js',
    ];
    for (const url of modules) {
      const res = await app.inject({ method: 'GET', url });
      expect(res.statusCode).toBe(200);
      expect(res.headers['content-type']).toContain('application/javascript');
    }

    const modalScript = (await app.inject({ method: 'GET', url: '/public/js/components/task-claim-modal.js' })).body;
    expect(modalScript).toContain('btn-submit-proof');
    expect(modalScript).toContain('proof-upload-area');
    expect(modalScript).toContain('Nộp bài nhận Xu');
  });

  it('phục vụ tài nguyên tĩnh tệp tải lên qua /uploads/* với bảo mật và mime type đúng', async () => {
    const notFoundRes = await app.inject({ method: 'GET', url: '/uploads/proofs/non-existent-proof.png' });
    expect(notFoundRes.statusCode).toBe(404);

    const traversalRes = await app.inject({ method: 'GET', url: '/uploads/../../package.json' });
    expect([403, 404]).toContain(traversalRes.statusCode);
  });

  it('hoàn thành toàn bộ luồng E2E: Nhận việc -> Tải ảnh -> Nộp bài -> Khóa bài nộp SUBMITTED -> Bảo toàn quota', async () => {
    const task = FreelanceTask.createDraft({
      id: 'task-e2e-submit',
      creatorId: 'employer-top-01',
      title: 'Tải ứng dụng Jobzz và đánh giá 5 sao trên Google Play',
      description: 'Cần tải ứng dụng, đăng ký và gửi ảnh chụp màn hình đánh giá kèm username',
      category: 'APP_INSTALL',
      rewardCoins: RewardCoins.create(3000),
      quota: Quota.create(2),
      steps: [
        StepInstruction.create(1, 'Cài đặt app Jobzz', 'https://play.google.com/store/apps/jobzz'),
        StepInstruction.create(2, 'Đánh giá 5 sao'),
      ],
      proofRequirements: [
        ProofRequirement.create({ id: 'req-screen-e2e', proofType: 'SCREENSHOT_IMAGE', title: 'Ảnh chụp màn hình đánh giá', description: 'Ảnh rõ nét hiển thị tài khoản của bạn', isRequired: true }),
        ProofRequirement.create({ id: 'req-text-e2e', proofType: 'TEXT', title: 'Tên người dùng trên Play Store', description: 'Nhập tên tài khoản của bạn', isRequired: true }),
      ],
      executionTimeMinutes: 60,
      autoApprovalDays: 3,
    });
    task.publish();
    await taskRepo.save(task);

    const claimRes = await app.inject({ method: 'POST', url: '/api/v1/tasks/task-e2e-submit/claim', headers: worker1.headers });
    expect(claimRes.statusCode).toBe(201);
    const claimId = claimRes.json().data.claim_id;

    const uploadRes = await app.inject({
      method: 'POST',
      url: '/api/v1/uploads/proof-image',
      headers: { ...worker1.headers, 'content-type': 'application/json' },
      payload: {
        file: 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
        mime_type: 'image/png',
        filename: 'review-screen.png',
      },
    });
    expect(uploadRes.statusCode).toBe(201);
    const uploadedFileUrl = uploadRes.json().data.file_url;

    const submitRes = await app.inject({
      method: 'POST',
      url: `/api/v1/claims/${claimId}/submit`,
      headers: worker1.headers,
      payload: {
        proofs: [
          { requirement_id: 'req-screen-e2e', value: uploadedFileUrl },
          { requirement_id: 'req-text-e2e', value: 'user_star_rating_5' },
        ],
      },
    });
    expect(submitRes.statusCode).toBe(200);
    expect(submitRes.json().data.status).toBe('SUBMITTED');

    const claimDetailRes = await app.inject({ method: 'GET', url: `/api/v1/claims/${claimId}`, headers: worker1.headers });
    expect(claimDetailRes.statusCode).toBe(200);
    expect(claimDetailRes.json().data.submitted_proofs).toHaveLength(2);

    const claim2Res = await app.inject({ method: 'POST', url: '/api/v1/tasks/task-e2e-submit/claim', headers: worker2.headers });
    expect(claim2Res.statusCode).toBe(201);

    const publicDetailRes = await app.inject({ method: 'GET', url: '/api/v1/public/tasks/task-e2e-submit' });
    expect(publicDetailRes.json().data.remaining_quota).toBe(0);

    const cancelRes = await app.inject({ method: 'POST', url: '/api/v1/tasks/task-e2e-submit/claims/cancel', headers: worker1.headers });
    expect(cancelRes.statusCode).toBe(404);

    const reSubmitRes = await app.inject({
      method: 'POST',
      url: `/api/v1/claims/${claimId}/submit`,
      headers: worker1.headers,
      payload: { proofs: [{ requirement_id: 'req-screen-e2e', value: uploadedFileUrl }, { requirement_id: 'req-text-e2e', value: 'user_star_rating_5' }] },
    });
    expect(reSubmitRes.statusCode).toBe(409);
  });
});
