import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { FastifyInstance } from 'fastify';
import { buildApp } from '../../src/app';
import path from 'path';

describe('T007-AUTH: Web UI Auth Separation (/) vs (/admin) E2E Tests', () => {
  let app: FastifyInstance;

  beforeEach(async () => {
    app = buildApp({
      publicDir: path.resolve(process.cwd(), 'public'),
      authConfig: {
        authSecret: 'e2e-ui-secret-key-at-least-32-characters-long',
        isProduction: false,
        cookieSecure: false,
        adminBootstrap: {
          email: 'admin@jobzz.e2e',
          password: 'AdminPassword123',
          fullName: 'Admin E2E',
        },
      },
    });
    await app.ready();
  });

  afterEach(async () => {
    await app.close();
  });

  it('Trang chủ (/) mặc định hiển thị Tìm Việc Làm, xóa Dev Role Switcher và ẩn toàn bộ giao diện Admin (REQ-AUTH-019..020)', async () => {
    const res = await app.inject({ method: 'GET', url: '/' });
    expect(res.statusCode).toBe(200);
    const html = res.body;

    expect(html).toContain('id="view-worker"');
    expect(html).toContain('id="worker-marketplace-container"');
    expect(html).toContain('id="navbar-auth-controls"');
    expect(html).not.toContain('dev-role-select');
    expect(html).not.toContain('create-task-form');
    expect(html).not.toContain('nav-tab-admin');
    expect(html).not.toContain('nav-tab-submissions');
    expect(html).not.toContain('nav-tab-payouts');
  });

  it('Trang /admin phục vụ cổng Đăng nhập Quản trị riêng, không có Dev Role Switcher (REQ-AUTH-023)', async () => {
    const res = await app.inject({ method: 'GET', url: '/admin' });
    expect(res.statusCode).toBe(200);
    const html = res.body;

    expect(html).toContain('id="admin-auth-gate"');
    expect(html).toContain('id="admin-login-container"');
    expect(html).toContain('id="admin-workspace"');
    expect(html).toContain('/public/js/admin-app.js');
    expect(html).not.toContain('dev-role-select');
  });

  it('Phục vụ đầy đủ các JS module xác thực thật và không còn header giả trong api.js (REQ-AUTH-019)', async () => {
    const modules = [
      '/public/js/auth-state.js',
      '/public/js/api.js',
      '/public/js/app.js',
      '/public/js/admin-app.js',
      '/public/js/components/navbar.js',
      '/public/js/components/auth-modal.js',
      '/public/js/components/admin-login-view.js',
    ];

    for (const url of modules) {
      const res = await app.inject({ method: 'GET', url });
      expect(res.statusCode).toBe(200);
      expect(res.headers['content-type']).toContain('application/javascript');
    }

    const apiJs = (await app.inject({ method: 'GET', url: '/public/js/api.js' })).body;
    expect(apiJs).toContain("credentials: 'same-origin'");
    expect(apiJs).not.toContain('x-user-role');
    expect(apiJs).not.toContain('x-user-id');
  });
});
