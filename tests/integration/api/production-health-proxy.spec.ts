import { describe, expect, it } from 'vitest';
import { buildApp } from '../../../src/app';
import { checkDatabaseHealth } from '../../../src/infra/database/db-health.adapter';
import { StorageConfigError } from '../../../src/shared/errors/storage-errors';

describe('T002-PROD: Deep Health Check (/health) & Reverse Proxy trustProxy', () => {
  describe('GET /health (REQ-PROD-010..012, NFR-PERF-01)', () => {
    it('trả 200 UP kèm database in-memory và storage local khi chạy mặc định', async () => {
      const app = buildApp({ env: { NODE_ENV: 'test' } });
      const res = await app.inject({ method: 'GET', url: '/health' });
      const body = res.json();

      expect(res.statusCode).toBe(200);
      expect(body.status).toBe('UP');
      expect(body.service).toBe('Jobzz Bounty Task Platform');
      expect(typeof body.timestamp).toBe('string');
      expect(body.environment).toBe('test');
      expect(body.database).toMatchObject({ mode: 'in-memory', status: 'in-memory' });
      expect(body.storage).toEqual({ mode: 'local' });
      await app.close();
    });

    it('trả 200 UP với database postgresql connected và storage supabase khi khỏe mạnh', async () => {
      const app = buildApp({
        env: {
          NODE_ENV: 'test',
          SUPABASE_URL: 'https://demo.supabase.co',
          SUPABASE_SERVICE_ROLE_KEY: 'secret-key-should-not-appear',
          SUPABASE_STORAGE_BUCKET: 'proofs',
        },
        checkDbHealth: () => checkDatabaseHealth(true, async () => [{ ok: 1 }], 500),
      });

      const res = await app.inject({ method: 'GET', url: '/health' });
      const rawText = res.body;
      const body = res.json();

      expect(res.statusCode).toBe(200);
      expect(body.status).toBe('UP');
      expect(body.database.mode).toBe('postgresql');
      expect(body.database.status).toBe('connected');
      expect(typeof body.database.latency_ms).toBe('number');
      expect(body.storage).toEqual({ mode: 'supabase' });
      expect(rawText).not.toContain('secret-key-should-not-appear');
      await app.close();
    });

    it('trả 503 DEGRADED khi ping PostgreSQL lỗi hoặc timeout và tuyệt đối không lộ DATABASE_URL', async () => {
      const fakeDbUrl = 'postgresql://admin:SuperSecretDbPass@db.internal:5432/jobzz';
      const appFail = buildApp({
        env: { NODE_ENV: 'test' },
        checkDbHealth: () =>
          checkDatabaseHealth(
            true,
            async () => {
              throw new Error(`Connection failed for ${fakeDbUrl}`);
            },
            500
          ),
      });

      const resFail = await appFail.inject({ method: 'GET', url: '/health' });
      expect(resFail.statusCode).toBe(503);
      expect(resFail.json().status).toBe('DEGRADED');
      expect(resFail.json().database).toMatchObject({ mode: 'postgresql', status: 'disconnected' });
      expect(resFail.body).not.toContain('SuperSecretDbPass');
      expect(resFail.body).not.toContain('postgresql://');
      await appFail.close();

      // Kiểm tra timeout cứng không gây treo và giải phóng timer sạch
      const statusTimeout = await checkDatabaseHealth(
        true,
        () => new Promise(() => { /* never resolves */ }),
        40
      );
      expect(statusTimeout.mode).toBe('postgresql');
      expect(statusTimeout.status).toBe('disconnected');
    });

    it('fail-fast khi cấu hình Supabase nửa vời trong env truyền vào buildApp', () => {
      expect(() =>
        buildApp({
          env: {
            NODE_ENV: 'test',
            SUPABASE_URL: 'https://demo.supabase.co',
          },
        })
      ).toThrowError(StorageConfigError);
    });
  });

  describe('Reverse Proxy trustProxy & Login Rate Limiter (REQ-PROD-007, 008)', () => {
    it('khi bật trustProxy=true, đọc đúng IP thật từ X-Forwarded-For để cô lập brute-force theo từng client IP', async () => {
      const app = buildApp({
        env: { NODE_ENV: 'test', TRUST_PROXY: 'true' },
      });

      const identifier = 'victim@jobzz.local';
      // 5 lần đăng nhập sai từ IP A (203.0.113.10)
      for (let i = 0; i < 5; i++) {
        const res = await app.inject({
          method: 'POST',
          url: '/api/v1/auth/login',
          headers: { 'x-forwarded-for': '203.0.113.10' },
          payload: { identifier, password: 'WrongPassword123' },
        });
        expect(res.statusCode).toBe(401);
      }

      // Lần thứ 6 từ IP A bị chặn 429
      const blockedA = await app.inject({
        method: 'POST',
        url: '/api/v1/auth/login',
        headers: { 'x-forwarded-for': '203.0.113.10' },
        payload: { identifier, password: 'WrongPassword123' },
      });
      expect(blockedA.statusCode).toBe(429);
      expect(blockedA.json().error.code).toBe('AUTH_TOO_MANY_ATTEMPTS');

      // Request từ IP B (203.0.113.99) không bị chặn oan do proxy dùng chung socket
      const fromIpB = await app.inject({
        method: 'POST',
        url: '/api/v1/auth/login',
        headers: { 'x-forwarded-for': '203.0.113.99' },
        payload: { identifier, password: 'WrongPassword123' },
      });
      expect(fromIpB.statusCode).toBe(401);

      await app.close();
    });

    it('khi non-production mặc định (trustProxy=false), bỏ qua X-Forwarded-For giả mạo để không thể né rate limit', async () => {
      const app = buildApp({
        env: { NODE_ENV: 'test' },
      });

      const identifier = 'spoof-test@jobzz.local';
      // Kẻ tấn công đổi X-Forwarded-For ngẫu nhiên mỗi request
      for (let i = 0; i < 5; i++) {
        const res = await app.inject({
          method: 'POST',
          url: '/api/v1/auth/login',
          headers: { 'x-forwarded-for': `198.51.100.${i + 1}` },
          payload: { identifier, password: 'WrongPassword123' },
        });
        expect(res.statusCode).toBe(401);
      }

      // Lần 6 vẫn bị chặn 429 vì Fastify không tin X-Forwarded-For giả
      const blocked = await app.inject({
        method: 'POST',
        url: '/api/v1/auth/login',
        headers: { 'x-forwarded-for': '198.51.100.250' },
        payload: { identifier, password: 'WrongPassword123' },
      });
      expect(blocked.statusCode).toBe(429);

      await app.close();
    });
  });
});
