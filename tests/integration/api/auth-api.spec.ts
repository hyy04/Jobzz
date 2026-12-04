import { describe, it, expect, beforeEach } from 'vitest';
import { FastifyInstance } from 'fastify';
import { buildApp } from '../../../src/app';
import { InMemoryTaskRepository } from '../../../src/infra/repositories/in-memory-task.repository';
import { InMemoryUserRepository } from '../../../src/infra/repositories/in-memory-user.repository';

describe('T004-AUTH: Auth API & Negative Security Integration Tests', () => {
  let app: FastifyInstance;
  const adminEmail = 'admin@jobzz.test';
  const adminPassword = 'AdminStrongPassword123';

  beforeEach(async () => {
    app = buildApp({
      taskRepository: new InMemoryTaskRepository(true),
      userRepository: new InMemoryUserRepository(),
      authConfig: {
        authSecret: 'integration-test-secret-key-at-least-32-chars-long',
        isProduction: false,
        cookieSecure: false,
        adminBootstrap: {
          email: adminEmail,
          password: adminPassword,
          fullName: 'Admin Hệ Thống',
        },
      },
    });
    await app.ready();
  });

  it('Worker đăng ký bằng email/SĐT, tự cấp HttpOnly Cookie và truy cập /me (REQ-AUTH-001, REQ-AUTH-012)', async () => {
    const regRes = await app.inject({
      method: 'POST',
      url: '/api/v1/auth/register',
      payload: {
        full_name: 'Nguyễn Văn Worker',
        email: 'worker1@jobzz.test',
        phone: '0912345678',
        password: 'Password123',
        role: 'ADMIN', // Cố tình gửi role ADMIN để test chống Mass Assignment (REQ-AUTH-004)
      },
    });

    expect(regRes.statusCode).toBe(201);
    const body = regRes.json();
    expect(body.data.user.role).toBe('WORKER');
    expect(body.data.user).not.toHaveProperty('password_hash');
    expect(body.data.access_token).toBeTruthy();

    const setCookie = regRes.headers['set-cookie'] as string;
    expect(setCookie).toContain('jobzz_session=');
    expect(setCookie).toContain('HttpOnly');
    expect(setCookie).toContain('SameSite=Lax');

    const meRes = await app.inject({
      method: 'GET',
      url: '/api/v1/auth/me',
      headers: { cookie: setCookie.split(';')[0] },
    });
    expect(meRes.statusCode).toBe(200);
    expect(meRes.json().data.user.email).toBe('worker1@jobzz.test');
    expect(meRes.json().data.user.role).toBe('WORKER');
  });

  it('Từ chối hoàn toàn header giả lập x-user-role / x-worker-id (REQ-AUTH-015..016, INV-AUTH-04)', async () => {
    const spoofAdmin = await app.inject({
      method: 'GET',
      url: '/api/v1/tasks',
      headers: { 'x-user-role': 'ADMIN', 'x-admin-id': 'adm-fake' },
    });
    expect(spoofAdmin.statusCode).toBe(401);
    expect(spoofAdmin.json().error.code).toBe('AUTH_UNAUTHORIZED');

    const spoofWorker = await app.inject({
      method: 'GET',
      url: '/api/v1/worker/wallet',
      headers: { 'x-user-role': 'WORKER', 'x-worker-id': 'worker-001' },
    });
    expect(spoofWorker.statusCode).toBe(401);
    expect(spoofWorker.json().error.code).toBe('AUTH_UNAUTHORIZED');
  });

  it('Phân quyền chặt WORKER vs ADMIN (403 Forbidden) và đăng nhập Admin qua cổng riêng (REQ-AUTH-010, REQ-AUTH-017)', async () => {
    // 1. Đăng ký Worker
    const reg = await app.inject({
      method: 'POST',
      url: '/api/v1/auth/register',
      payload: { full_name: 'Worker User', email: 'w@jobzz.test', password: 'Password123' },
    });
    const workerToken = reg.json().data.access_token;

    // Worker gọi API Admin -> 403
    const workerCallAdmin = await app.inject({
      method: 'GET',
      url: '/api/v1/tasks',
      headers: { authorization: `Bearer ${workerToken}` },
    });
    expect(workerCallAdmin.statusCode).toBe(403);

    // Worker không thể đăng nhập qua cổng Admin
    const workerAdminLogin = await app.inject({
      method: 'POST',
      url: '/api/v1/auth/admin/login',
      payload: { identifier: 'w@jobzz.test', password: 'Password123' },
    });
    expect(workerAdminLogin.statusCode).toBe(401);

    // 2. Đăng nhập Admin thật
    const adminLogin = await app.inject({
      method: 'POST',
      url: '/api/v1/auth/admin/login',
      payload: { identifier: adminEmail, password: adminPassword },
    });
    expect(adminLogin.statusCode).toBe(200);
    const adminToken = adminLogin.json().data.access_token;
    expect(adminLogin.json().data.user.role).toBe('ADMIN');

    // Admin gọi API quản trị -> 200
    const adminTasks = await app.inject({
      method: 'GET',
      url: '/api/v1/tasks',
      headers: { authorization: `Bearer ${adminToken}` },
    });
    expect(adminTasks.statusCode).toBe(200);

    // Admin gọi API ví Worker -> 403
    const adminCallWallet = await app.inject({
      method: 'GET',
      url: '/api/v1/worker/wallet',
      headers: { authorization: `Bearer ${adminToken}` },
    });
    expect(adminCallWallet.statusCode).toBe(403);
  });

  it('Logout xóa Cookie và thu hồi JWT cũ không cho tái sử dụng (REQ-AUTH-014, INV-AUTH-05)', async () => {
    const reg = await app.inject({
      method: 'POST',
      url: '/api/v1/auth/register',
      payload: { full_name: 'Logout Test', email: 'logout@jobzz.test', password: 'Password123' },
    });
    const token = reg.json().data.access_token;

    const logoutRes = await app.inject({
      method: 'POST',
      url: '/api/v1/auth/logout',
      headers: { authorization: `Bearer ${token}` },
    });
    expect(logoutRes.statusCode).toBe(200);
    expect(logoutRes.headers['set-cookie']).toContain('Max-Age=0');

    const replayMe = await app.inject({
      method: 'GET',
      url: '/api/v1/auth/me',
      headers: { authorization: `Bearer ${token}` },
    });
    expect(replayMe.statusCode).toBe(401);
    expect(replayMe.json().error.code).toBe('AUTH_UNAUTHORIZED');
  });

  it('Chống brute-force khóa tạm sau 5 lần đăng nhập sai (REQ-AUTH-008)', async () => {
    await app.inject({
      method: 'POST',
      url: '/api/v1/auth/register',
      payload: { full_name: 'Brute Target', email: 'brute@jobzz.test', password: 'Password123' },
    });

    for (let i = 0; i < 5; i++) {
      const fail = await app.inject({
        method: 'POST',
        url: '/api/v1/auth/login',
        payload: { identifier: 'brute@jobzz.test', password: 'WrongPassword1' },
      });
      expect(fail.statusCode).toBe(401);
    }

    const blocked = await app.inject({
      method: 'POST',
      url: '/api/v1/auth/login',
      payload: { identifier: 'brute@jobzz.test', password: 'Password123' },
    });
    expect(blocked.statusCode).toBe(429);
    expect(blocked.json().error.code).toBe('AUTH_TOO_MANY_ATTEMPTS');
  });

  it('Khách vãng lai vẫn xem được danh sách nhiệm vụ công khai mà không cần đăng nhập (REQ-AUTH-018)', async () => {
    const res = await app.inject({ method: 'GET', url: '/api/v1/public/tasks' });
    expect(res.statusCode).toBe(200);
  });
});
