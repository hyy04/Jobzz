import { describe, it, expect, beforeEach } from 'vitest';
import { FastifyInstance } from 'fastify';
import { buildApp } from '../../../src/app';
import { FreelanceTask } from '../../../src/domain/entities/freelance-task.entity';
import { TaskRepositoryPort } from '../../../src/usecase/ports/task-repository.port';
import { TaskProgressPort, TaskProgress } from '../../../src/usecase/ports/task-progress.port';
import { TaskAuditLogPort, AuditLogEntry } from '../../../src/usecase/ports/task-audit-log.port';
import { TaskConcurrencyConflictError, TaskNotFoundError } from '../../../src/shared/errors/task-errors';
import {
  createTestAuthConfig,
  loginTestAdmin,
  registerTestWorker,
  TestAuthSession,
} from '../../helpers/auth-test.helper';

class InMemoryTaskRepository implements TaskRepositoryPort {
  private tasks = new Map<string, FreelanceTask>();
  private versions = new Map<string, number>();
  public async save(task: FreelanceTask): Promise<void> {
    this.tasks.set(task.getId(), task);
    this.versions.set(task.getId(), task.getVersion());
  }
  public async findById(id: string): Promise<FreelanceTask | null> { return this.tasks.get(id) || null; }
  public async findAll(): Promise<FreelanceTask[]> { return Array.from(this.tasks.values()).reverse(); }
  public async update(task: FreelanceTask, expectedVersion: number): Promise<void> {
    const currentDbVersion = this.versions.get(task.getId());
    if (currentDbVersion === undefined) throw new TaskNotFoundError();
    if (currentDbVersion !== expectedVersion) throw new TaskConcurrencyConflictError();
    this.tasks.set(task.getId(), task);
    this.versions.set(task.getId(), task.getVersion());
  }
}

class StubTaskProgressAdapter implements TaskProgressPort {
  public progressMap = new Map<string, TaskProgress>();
  public async getProgress(taskId: string): Promise<TaskProgress> {
    return this.progressMap.get(taskId) || { approved_count: 0, in_progress_count: 0 };
  }
}

class InMemoryAuditLogRepository implements TaskAuditLogPort {
  public logs: AuditLogEntry[] = [];
  public async log(entry: AuditLogEntry): Promise<void> { this.logs.push(entry); }
}

describe('Interface Layer: Fastify HTTP API & BDD Scenarios (T006)', () => {
  let app: FastifyInstance;
  let taskRepo: InMemoryTaskRepository;
  let progressPort: StubTaskProgressAdapter;
  let auditRepo: InMemoryAuditLogRepository;
  let admin: TestAuthSession;
  let worker: TestAuthSession;

  beforeEach(async () => {
    taskRepo = new InMemoryTaskRepository();
    progressPort = new StubTaskProgressAdapter();
    auditRepo = new InMemoryAuditLogRepository();

    app = buildApp({
      taskRepository: taskRepo,
      taskProgressPort: progressPort,
      taskAuditLogPort: auditRepo,
      authConfig: createTestAuthConfig(),
    });
    await app.ready();
    admin = await loginTestAdmin(app);
    worker = await registerTestWorker(app, 'taskapi');
  });

  it('Health Check route hoạt động', async () => {
    const res = await app.inject({ method: 'GET', url: '/health' });
    expect(res.statusCode).toBe(200);
    expect(JSON.parse(res.payload).status).toBe('UP');
  });

  describe('Kịch bản BDD 1: Admin tạo và xuất bản nhiệm vụ thành công', () => {
    it('POST /api/v1/tasks trả về 201 Created và dữ liệu chuẩn', async () => {
      const res = await app.inject({
        method: 'POST',
        url: '/api/v1/tasks',
        headers: admin.headers,
        payload: {
          title: 'Cài đặt và trải nghiệm game bắn súng 3D',
          description: 'Tải game từ kho ứng dụng chính thức, hoàn thành màn hướng dẫn tân thủ trong 10 phút.',
          category: 'APP_INSTALL',
          reward_coins: 5000,
          quota: 100,
          auto_publish: true,
          steps: [{ step_number: 1, instruction: 'Tải game theo liên kết sau', target_url: 'https://games.example.com/download' }],
          proof_requirements: [{ proof_type: 'SCREENSHOT_IMAGE', title: 'Ảnh hoàn thành màn 1', description: 'Chụp lại màn hình kết quả chiến thắng màn 1', is_required: true }],
        },
      });
      expect(res.statusCode).toBe(201);
      const json = JSON.parse(res.payload);
      expect(json.success).toBe(true);
      expect(json.data.status).toBe('ACTIVE');
      expect(json.data.total_reward_coins).toBe(500000);
    });
  });

  describe('Kịch bản BDD 2: Worker cố tình tạo nhiệm vụ (RBAC Check)', () => {
    it('POST /api/v1/tasks từ chối với 403 Forbidden', async () => {
      const res = await app.inject({
        method: 'POST',
        url: '/api/v1/tasks',
        headers: worker.headers,
        payload: {
          title: 'Nhiệm vụ tự phát từ worker',
          description: 'Mô tả nhiệm vụ này không được phép tạo bởi worker',
          category: 'OTHER',
          reward_coins: 1000,
          quota: 10,
        },
      });
      expect(res.statusCode).toBe(403);
      expect(JSON.parse(res.payload).error.code).toBe('FORBIDDEN');
    });
  });

  describe('Kịch bản BDD 3: Xuất bản thất bại vì URL không an toàn (SEC-01)', () => {
    it('từ chối liên kết http:// với 400 Bad Request và mã INSECURE_URL_PROTOCOL', async () => {
      const res = await app.inject({
        method: 'POST',
        url: '/api/v1/tasks',
        headers: admin.headers,
        payload: {
          title: 'Cài đặt app với link nguy hiểm',
          description: 'Mô tả nhiệm vụ với liên kết không sử dụng giao thức bảo mật',
          category: 'APP_INSTALL',
          reward_coins: 2000,
          quota: 50,
          steps: [{ step_number: 1, instruction: 'Bấm vào link không an toàn', target_url: 'http://insecure-site.com' }],
          proof_requirements: [{ proof_type: 'TEXT', title: 'Mã số', description: 'Nhập mã số xác nhận' }],
        },
      });
      expect(res.statusCode).toBe(400);
      expect(JSON.parse(res.payload).error.code).toBe('INSECURE_URL_PROTOCOL');
    });
  });

  describe('Kịch bản BDD 4: Admin cố tình giảm Quota dưới mức an toàn (ARCH-01)', () => {
    it('từ chối giảm quota < (approved + in_progress) với mã QUOTA_REDUCTION_CONFLICT', async () => {
      const createRes = await app.inject({
        method: 'POST',
        url: '/api/v1/tasks',
        headers: admin.headers,
        payload: { title: 'Nhiệm vụ kiểm tra giới hạn quota', description: 'Mô tả nhiệm vụ với quota ban đầu là 100 slot', category: 'SURVEY', reward_coins: 1000, quota: 100 },
      });
      const taskId = JSON.parse(createRes.payload).data.id;
      progressPort.progressMap.set(taskId, { approved_count: 40, in_progress_count: 20 });

      const patchRes = await app.inject({
        method: 'PATCH',
        url: `/api/v1/tasks/${taskId}`,
        headers: admin.headers,
        payload: { expected_version: 1, quota: 50 },
      });
      expect(patchRes.statusCode).toBe(400);
      expect(JSON.parse(patchRes.payload).error.code).toBe('QUOTA_REDUCTION_CONFLICT');
    });
  });

  describe('Kịch bản BDD 5: Admin cố giảm Xu khi nhiệm vụ đang ACTIVE', () => {
    it('từ chối giảm reward_coins với mã IMMUTABLE_FIELD_MODIFICATION', async () => {
      const createRes = await app.inject({
        method: 'POST',
        url: '/api/v1/tasks',
        headers: admin.headers,
        payload: {
          title: 'Nhiệm vụ kiểm tra giảm mức thưởng',
          description: 'Mô tả nhiệm vụ đang hoạt động công khai cho cộng đồng',
          category: 'SURVEY',
          reward_coins: 5000,
          quota: 100,
          auto_publish: true,
          steps: [{ step_number: 1, instruction: 'Làm theo hướng dẫn cụ thể 12345' }],
          proof_requirements: [{ proof_type: 'TEXT', title: 'Mã số', description: 'Mô tả bằng chứng' }],
        },
      });
      const taskData = JSON.parse(createRes.payload).data;
      const patchRes = await app.inject({
        method: 'PATCH',
        url: `/api/v1/tasks/${taskData.id}`,
        headers: admin.headers,
        payload: { expected_version: taskData.version, reward_coins: 3000 },
      });
      expect(patchRes.statusCode).toBe(400);
      expect(JSON.parse(patchRes.payload).error.code).toBe('IMMUTABLE_FIELD_MODIFICATION');
    });
  });

  describe('Kịch bản BDD 6: Chuyển đổi trạng thái vòng đời nhiệm vụ', () => {
    it('cho phép chuyển đổi DRAFT -> ACTIVE -> PAUSED -> ACTIVE -> CLOSE', async () => {
      const createRes = await app.inject({
        method: 'POST',
        url: '/api/v1/tasks',
        headers: admin.headers,
        payload: {
          title: 'Nhiệm vụ kiểm tra chuyển trạng thái',
          description: 'Mô tả kiểm tra vòng đời trạng thái nhiệm vụ tự do',
          category: 'SURVEY',
          reward_coins: 1000,
          quota: 50,
          steps: [{ step_number: 1, instruction: 'Làm theo các bước hướng dẫn cụ thể' }],
          proof_requirements: [{ proof_type: 'TEXT', title: 'Mã số', description: 'Mô tả bằng chứng' }],
        },
      });
      let taskData = JSON.parse(createRes.payload).data;
      for (const [action, expected] of [['PUBLISH', 'ACTIVE'], ['PAUSE', 'PAUSED'], ['RESUME', 'ACTIVE'], ['CLOSE', 'CLOSED']] as const) {
        const res = await app.inject({
          method: 'POST',
          url: `/api/v1/tasks/${taskData.id}/status`,
          headers: admin.headers,
          payload: { action, expected_version: taskData.version },
        });
        expect(res.statusCode).toBe(200);
        taskData = JSON.parse(res.payload).data;
        expect(taskData.status).toBe(expected);
      }
      expect(taskData.closed_at).not.toBeNull();
      expect(taskData.grace_period_ends_at).not.toBeNull();
    });
  });

  describe('Kịch bản BDD 7: Xung đột cập nhật đồng thời (OCC)', () => {
    it('từ chối cập nhật khi expected_version sai lệch với mã CONCURRENCY_CONFLICT (409)', async () => {
      const createRes = await app.inject({
        method: 'POST',
        url: '/api/v1/tasks',
        headers: admin.headers,
        payload: { title: 'Nhiệm vụ kiểm tra xung đột phiên OCC', description: 'Mô tả nhiệm vụ kiểm tra xung đột cập nhật đồng thời', category: 'SURVEY', reward_coins: 1000, quota: 50 },
      });
      const taskId = JSON.parse(createRes.payload).data.id;
      const patchRes = await app.inject({
        method: 'PATCH',
        url: `/api/v1/tasks/${taskId}`,
        headers: admin.headers,
        payload: { expected_version: 999, title: 'Tiêu đề cập nhật đồng thời gây lỗi' },
      });
      expect(patchRes.statusCode).toBe(409);
      expect(JSON.parse(patchRes.payload).error.code).toBe('CONCURRENCY_CONFLICT');
    });
  });

  describe('Kịch bản BDD 8: Quyền xem chi tiết nhiệm vụ (Worker vs Admin)', () => {
    it('chặn Worker xem nhiệm vụ khi còn DRAFT nhưng cho phép khi ACTIVE', async () => {
      const createRes = await app.inject({
        method: 'POST',
        url: '/api/v1/tasks',
        headers: admin.headers,
        payload: {
          title: 'Nhiệm vụ chưa công khai trên bảng tin',
          description: 'Bản thảo chỉ có quản trị viên mới được phép xem trước',
          category: 'SURVEY',
          reward_coins: 1000,
          quota: 50,
          steps: [{ step_number: 1, instruction: 'Bước 1 làm khảo sát cụ thể' }],
          proof_requirements: [{ proof_type: 'TEXT', title: 'Mã số', description: 'Mô tả bằng chứng' }],
        },
      });
      const taskId = JSON.parse(createRes.payload).data.id;

      expect((await app.inject({ method: 'GET', url: `/api/v1/tasks/${taskId}`, headers: worker.headers })).statusCode).toBe(404);
      expect((await app.inject({ method: 'GET', url: `/api/v1/tasks/${taskId}`, headers: admin.headers })).statusCode).toBe(200);

      await app.inject({ method: 'POST', url: `/api/v1/tasks/${taskId}/status`, headers: admin.headers, payload: { action: 'PUBLISH', expected_version: 1 } });

      const workerRes2 = await app.inject({ method: 'GET', url: `/api/v1/tasks/${taskId}`, headers: worker.headers });
      expect(workerRes2.statusCode).toBe(200);
      expect(JSON.parse(workerRes2.payload).data.progress.remaining_slots).toBe(50);
    });

    it('REQ-PUI-001 & REQ-PUI-004: Admin có thể lấy danh sách toàn bộ nhiệm vụ (GET /api/v1/tasks)', async () => {
      for (const idx of [1, 2]) {
        const res = await app.inject({
          method: 'POST',
          url: '/api/v1/tasks',
          headers: admin.headers,
          payload: {
            title: `Nhiệm vụ danh sách ${idx}`,
            description: `Mô tả chi tiết nhiệm vụ danh sách ${idx} đầy đủ độ dài quy định`,
            category: 'APP_INSTALL',
            reward_coins: 1000 * idx,
            quota: 10 * idx,
            steps: [{ step_number: 1, instruction: 'Bước 1: Cài đặt ứng dụng trên thiết bị' }],
            proof_requirements: [{ proof_type: 'TEXT', title: 'Tên tài khoản', description: 'Ghi rõ tên tài khoản đã đăng ký' }],
          },
        });
        expect(res.statusCode).toBe(201);
      }

      const listRes = await app.inject({ method: 'GET', url: '/api/v1/tasks', headers: admin.headers });
      expect(listRes.statusCode).toBe(200);
      expect(JSON.parse(listRes.payload).data.length).toBeGreaterThanOrEqual(2);

      const workerListRes = await app.inject({ method: 'GET', url: '/api/v1/tasks', headers: worker.headers });
      expect(workerListRes.statusCode).toBe(403);
    });
  });
});
