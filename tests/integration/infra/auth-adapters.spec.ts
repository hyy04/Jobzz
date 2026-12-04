import { describe, it, expect } from 'vitest';
import { ScryptPasswordHasherAdapter } from '../../../src/infra/security/scrypt-password-hasher.adapter';
import { HmacJwtTokenAdapter } from '../../../src/infra/security/hmac-jwt-token.adapter';
import { InMemoryLoginThrottleAdapter } from '../../../src/infra/security/in-memory-login-throttle.adapter';
import { InMemoryTokenRevocationAdapter } from '../../../src/infra/security/in-memory-token-revocation.adapter';
import { InMemoryUserRepository } from '../../../src/infra/repositories/in-memory-user.repository';
import { loadAuthConfig } from '../../../src/infra/config/auth-config';
import { UserAccount } from '../../../src/domain/entities/user-account.entity';
import { AuthConfigError, AuthIdentifierExistsError } from '../../../src/shared/errors/auth-errors';

describe('T003-AUTH: Infra Crypto, Auth Config & Repositories', () => {
  it('ScryptPasswordHasherAdapter băm với salt ngẫu nhiên và verify chính xác (NFR-SEC-01)', async () => {
    const hasher = new ScryptPasswordHasherAdapter();
    const h1 = await hasher.hash('Password123');
    const h2 = await hasher.hash('Password123');

    expect(h1).not.toBe(h2);
    expect(h1.startsWith('scrypt$')).toBe(true);
    expect(await hasher.verify('Password123', h1)).toBe(true);
    expect(await hasher.verify('WrongPass123', h1)).toBe(false);
    expect(await hasher.verify('Password123', 'invalid-format')).toBe(false);
  });

  it('HmacJwtTokenAdapter ký HS256, phát hiện giả mạo chữ ký và token hết hạn (REQ-AUTH-001..015)', () => {
    const secret = 'test-secret-key-at-least-32-characters-long-12345';
    const jwt = new HmacJwtTokenAdapter(secret);
    const { token, claims } = jwt.sign({ sub: 'usr-1', role: 'WORKER' }, 3600);

    const verified = jwt.verify(token);
    expect(verified?.sub).toBe('usr-1');
    expect(verified?.role).toBe('WORKER');
    expect(verified?.jti).toBe(claims.jti);

    // Giả mạo payload
    const [h, , s] = token.split('.');
    const forgedPayload = Buffer.from(JSON.stringify({ ...claims, role: 'ADMIN' })).toString('base64url');
    expect(jwt.verify(`${h}.${forgedPayload}.${s}`)).toBeNull();

    // Ký bằng secret khác
    const otherJwt = new HmacJwtTokenAdapter('another-secret-key-at-least-32-characters-long');
    expect(otherJwt.verify(token)).toBeNull();

    // Token đã hết hạn
    const expired = jwt.sign({ sub: 'usr-1', role: 'WORKER' }, -10);
    expect(jwt.verify(expired.token)).toBeNull();
  });

  it('InMemoryLoginThrottleAdapter chặn sau 5 lần sai và mở lại sau reset (REQ-AUTH-008)', async () => {
    const throttle = new InMemoryLoginThrottleAdapter(5, 60_000);
    for (let i = 0; i < 4; i++) {
      await throttle.recordFailure('k1');
      expect(await throttle.isBlocked('k1')).toBe(false);
    }
    await throttle.recordFailure('k1');
    expect(await throttle.isBlocked('k1')).toBe(true);
    await throttle.reset('k1');
    expect(await throttle.isBlocked('k1')).toBe(false);
  });

  it('InMemoryTokenRevocationAdapter thu hồi jti cho tới hết hạn (REQ-AUTH-014, INV-AUTH-05)', async () => {
    const store = new InMemoryTokenRevocationAdapter();
    expect(await store.isRevoked('jti-1')).toBe(false);
    await store.revoke('jti-1', new Date(Date.now() + 60_000));
    expect(await store.isRevoked('jti-1')).toBe(true);
    await store.revoke('jti-expired', new Date(Date.now() - 1000));
    expect(await store.isRevoked('jti-expired')).toBe(false);
  });

  it('InMemoryUserRepository chặn đăng ký trùng email/SĐT đồng thời (NFR-REL-01)', async () => {
    const repo = new InMemoryUserRepository();
    const hash = 'scrypt$0123456789abcdef0123456789abcdef$deadbeefdeadbeef';
    const u1 = UserAccount.createWorker({ id: 'u1', email: 'dup@jobzz.vn', fullName: 'User 1', passwordHash: hash });
    const u2 = UserAccount.createWorker({ id: 'u2', email: 'DUP@jobzz.vn', fullName: 'User 2', passwordHash: hash });

    const results = await Promise.allSettled([repo.save(u1), repo.save(u2)]);
    const rejected = results.filter((r) => r.status === 'rejected');
    expect(rejected).toHaveLength(1);
    expect((rejected[0] as PromiseRejectedResult).reason).toBeInstanceOf(AuthIdentifierExistsError);
  });

  it('loadAuthConfig fail-fast khi NODE_ENV=production thiếu AUTH_SECRET hoặc ADMIN env (REQ-AUTH-009)', () => {
    expect(() => loadAuthConfig({ NODE_ENV: 'production' })).toThrow(AuthConfigError);
    expect(() =>
      loadAuthConfig({
        NODE_ENV: 'production',
        AUTH_SECRET: 'short',
        ADMIN_EMAIL: 'admin@jobzz.vn',
        ADMIN_PASSWORD: 'StrongPassword123',
      })
    ).toThrow(AuthConfigError);

    const okProd = loadAuthConfig({
      NODE_ENV: 'production',
      AUTH_SECRET: 'production-secret-key-minimum-32-chars-ok',
      ADMIN_EMAIL: 'admin@jobzz.vn',
      ADMIN_PASSWORD: 'StrongPassword123',
    });
    expect(okProd.cookieSecure).toBe(true);
    expect(okProd.adminBootstrap?.email).toBe('admin@jobzz.vn');
  });
});
