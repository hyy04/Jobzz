import { FastifyInstance } from 'fastify';
import { AuthRuntimeConfig } from '../../src/infra/config/auth-config';

export const TEST_ADMIN_EMAIL = 'admin@jobzz.test';
export const TEST_ADMIN_PASSWORD = 'AdminPassword123';

export function createTestAuthConfig(): AuthRuntimeConfig {
  return {
    authSecret: 'vitest-suite-secret-key-at-least-32-chars-long-9999',
    isProduction: false,
    cookieSecure: false,
    adminBootstrap: {
      email: TEST_ADMIN_EMAIL,
      password: TEST_ADMIN_PASSWORD,
      fullName: 'Quản Trị Viên Test',
    },
  };
}

export interface TestAuthSession {
  id: string;
  role: 'WORKER' | 'ADMIN';
  token: string;
  cookie: string;
  headers: { authorization: string };
}

let workerSeq = 0;

export async function loginTestAdmin(app: FastifyInstance): Promise<TestAuthSession> {
  const res = await app.inject({
    method: 'POST',
    url: '/api/v1/auth/admin/login',
    payload: {
      identifier: TEST_ADMIN_EMAIL,
      password: TEST_ADMIN_PASSWORD,
    },
  });
  if (res.statusCode !== 200) {
    throw new Error(`Không thể đăng nhập Admin trong test: ${res.statusCode} ${res.payload}`);
  }
  const body = res.json();
  const setCookie = (res.headers['set-cookie'] as string) || '';
  return {
    id: body.data.user.id,
    role: 'ADMIN',
    token: body.data.access_token,
    cookie: setCookie.split(';')[0],
    headers: { authorization: `Bearer ${body.data.access_token}` },
  };
}

export async function registerTestWorker(
  app: FastifyInstance,
  label = 'worker'
): Promise<TestAuthSession> {
  const seq = ++workerSeq;
  const email = `${label.toLowerCase().replace(/[^a-z0-9]/g, '')}.${seq}@jobzz.test`;
  const res = await app.inject({
    method: 'POST',
    url: '/api/v1/auth/register',
    payload: {
      full_name: `Worker ${label} ${seq}`,
      email,
      password: 'WorkerPassword123',
    },
  });
  if (res.statusCode !== 201) {
    throw new Error(`Không thể đăng ký Worker trong test: ${res.statusCode} ${res.payload}`);
  }
  const body = res.json();
  const setCookie = (res.headers['set-cookie'] as string) || '';
  return {
    id: body.data.user.id,
    role: 'WORKER',
    token: body.data.access_token,
    cookie: setCookie.split(';')[0],
    headers: { authorization: `Bearer ${body.data.access_token}` },
  };
}
