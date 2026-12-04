import { describe, it, expect, beforeEach } from 'vitest';
import { UserAccount } from '../../../src/domain/entities/user-account.entity';
import { UserRepositoryPort } from '../../../src/usecase/ports/user-repository.port';
import { PasswordHasherPort } from '../../../src/usecase/ports/password-hasher.port';
import { AuthTokenClaims, SignedTokenResult, TokenServicePort } from '../../../src/usecase/ports/token-service.port';
import { TokenRevocationPort } from '../../../src/usecase/ports/token-revocation.port';
import { LoginThrottlePort } from '../../../src/usecase/ports/login-throttle.port';
import { RegisterWorkerUseCase } from '../../../src/usecase/register-worker.usecase';
import { LoginWorkerUseCase } from '../../../src/usecase/login-worker.usecase';
import { LoginAdminUseCase } from '../../../src/usecase/login-admin.usecase';
import { GetCurrentUserUseCase } from '../../../src/usecase/get-current-user.usecase';
import { LogoutUserUseCase } from '../../../src/usecase/logout-user.usecase';
import { BootstrapAdminUseCase } from '../../../src/usecase/bootstrap-admin.usecase';
import {
  AuthAccountSuspendedError,
  AuthIdentifierExistsError,
  AuthInvalidCredentialsError,
  AuthTooManyAttemptsError,
  AuthUnauthorizedError,
  AuthValidationError,
} from '../../../src/shared/errors/auth-errors';

class StubUserRepo implements UserRepositoryPort {
  public users = new Map<string, UserAccount>();
  async findById(id: string) { return this.users.get(id) || null; }
  async findByEmail(email: string) {
    return [...this.users.values()].find((u) => u.email === email) || null;
  }
  async findByPhone(phone: string) {
    return [...this.users.values()].find((u) => u.phone === phone) || null;
  }
  async findByIdentifier(id: string) {
    return (await this.findByEmail(id)) || (await this.findByPhone(id));
  }
  async save(user: UserAccount) { this.users.set(user.id, user); }
  async upsertAdmin(user: UserAccount) {
    const existing = user.email ? await this.findByEmail(user.email) : null;
    if (existing) {
      const updated = UserAccount.createAdmin({
        id: existing.id,
        email: user.email!,
        fullName: user.fullName,
        passwordHash: user.getPasswordHash(),
        now: existing.createdAt,
      });
      this.users.set(existing.id, updated);
      return updated;
    }
    this.users.set(user.id, user);
    return user;
  }
}

class StubHasher implements PasswordHasherPort {
  async hash(p: string) { return `hashed::${p}::0123456789abcdef`; }
  async verify(p: string, h: string) { return h === `hashed::${p}::0123456789abcdef`; }
  getDummyHash() { return 'hashed::dummy::0123456789abcdef'; }
}

class StubTokenService implements TokenServicePort {
  private seq = 0;
  sign(payload: { sub: string; role: 'WORKER' | 'ADMIN' }, ttl: number): SignedTokenResult {
    const now = Math.floor(Date.now() / 1000);
    const claims: AuthTokenClaims = { ...payload, jti: `jti-${++this.seq}`, iat: now, exp: now + ttl };
    return { token: JSON.stringify(claims), claims };
  }
  verify(token: string): AuthTokenClaims | null {
    try { return JSON.parse(token) as AuthTokenClaims; } catch { return null; }
  }
}

class StubRevocation implements TokenRevocationPort {
  public revoked = new Set<string>();
  async revoke(jti: string) { this.revoked.add(jti); }
  async isRevoked(jti: string) { return this.revoked.has(jti); }
}

class StubThrottle implements LoginThrottlePort {
  public counts = new Map<string, number>();
  async isBlocked(key: string) { return (this.counts.get(key) || 0) >= 5; }
  async recordFailure(key: string) { this.counts.set(key, (this.counts.get(key) || 0) + 1); }
  async reset(key: string) { this.counts.delete(key); }
}

describe('T002-AUTH: Auth Use Cases', () => {
  let repo: StubUserRepo;
  let hasher: StubHasher;
  let tokenService: StubTokenService;
  let revocation: StubRevocation;
  let throttle: StubThrottle;

  beforeEach(() => {
    repo = new StubUserRepo();
    hasher = new StubHasher();
    tokenService = new StubTokenService();
    revocation = new StubRevocation();
    throttle = new StubThrottle();
  });

  it('RegisterWorkerUseCase đăng ký WORKER mới, chặn trùng và chặn mật khẩu yếu (REQ-AUTH-001..004)', async () => {
    const uc = new RegisterWorkerUseCase(repo, hasher, tokenService);
    const res = await uc.execute({
      fullName: 'Nguyễn Văn A',
      email: 'Worker1@Jobzz.vn',
      phone: '0912345678',
      password: 'Password123',
    });

    expect(res.user.role).toBe('WORKER');
    expect(res.user.email).toBe('worker1@jobzz.vn');
    expect(res.expiresInSeconds).toBe(86400);
    expect(res.accessToken).toBeTruthy();

    await expect(
      uc.execute({ fullName: 'Trùng Email', email: 'worker1@jobzz.vn', password: 'Password123' })
    ).rejects.toThrow(AuthIdentifierExistsError);

    await expect(
      uc.execute({ fullName: 'Mật khẩu yếu', email: 'weak@jobzz.vn', password: 'onlyletters' })
    ).rejects.toThrow(AuthValidationError);
  });

  it('LoginWorkerUseCase đăng nhập thành công, chặn sai mật khẩu và khóa sau 5 lần (REQ-AUTH-005..008)', async () => {
    const reg = new RegisterWorkerUseCase(repo, hasher, tokenService);
    await reg.execute({ fullName: 'Worker B', phone: '0988777666', password: 'Password123' });

    const login = new LoginWorkerUseCase(repo, hasher, tokenService, throttle);
    for (let i = 0; i < 5; i++) {
      await expect(
        login.execute({ identifier: '0988777666', password: 'WrongPassword1', clientIp: '1.2.3.4' })
      ).rejects.toThrow(AuthInvalidCredentialsError);
    }

    await expect(
      login.execute({ identifier: '0988777666', password: 'Password123', clientIp: '1.2.3.4' })
    ).rejects.toThrow(AuthTooManyAttemptsError);

    const ok = await login.execute({ identifier: '+84988777666', password: 'Password123', clientIp: '9.9.9.9' });
    expect(ok.user.phone).toBe('0988777666');
  });

  it('BootstrapAdminUseCase & LoginAdminUseCase tách biệt hoàn toàn vai trò ADMIN và thu hồi phiên cũ (REQ-AUTH-009..011)', async () => {
    const bootstrap = new BootstrapAdminUseCase(repo, hasher);
    const adminProfile = await bootstrap.execute({
      email: 'admin@jobzz.vn',
      password: 'AdminPassword123',
      fullName: 'Admin Jobzz',
    });
    expect(adminProfile.role).toBe('ADMIN');

    const reg = new RegisterWorkerUseCase(repo, hasher, tokenService);
    const workerSession = await reg.execute({
      fullName: 'Worker C',
      email: 'worker.c@jobzz.vn',
      password: 'Password123',
    });

    const loginAdmin = new LoginAdminUseCase(repo, hasher, tokenService, revocation, throttle);
    // Worker không thể đăng nhập qua cổng Admin
    await expect(
      loginAdmin.execute({ identifier: 'worker.c@jobzz.vn', password: 'Password123', clientIp: '127.0.0.1' })
    ).rejects.toThrow(AuthInvalidCredentialsError);

    // Admin đăng nhập thành công và thu hồi phiên cũ
    const adminSession = await loginAdmin.execute({
      identifier: 'admin@jobzz.vn',
      password: 'AdminPassword123',
      clientIp: '127.0.0.1',
      previousToken: workerSession.accessToken,
    });
    expect(adminSession.user.role).toBe('ADMIN');
    expect(adminSession.expiresInSeconds).toBe(28800);
    const oldClaims = tokenService.verify(workerSession.accessToken)!;
    expect(await revocation.isRevoked(oldClaims.jti)).toBe(true);
  });

  it('GetCurrentUserUseCase & LogoutUserUseCase xử lý /me, SUSPENDED và thu hồi jti (REQ-AUTH-012..014)', async () => {
    const reg = new RegisterWorkerUseCase(repo, hasher, tokenService);
    const session = await reg.execute({ fullName: 'Worker D', email: 'd@jobzz.vn', password: 'Password123' });

    const getMe = new GetCurrentUserUseCase(repo);
    const profile = await getMe.execute(session.user.id);
    expect(profile.id).toBe(session.user.id);

    const userEntity = (await repo.findById(session.user.id))!;
    userEntity.suspend();
    await expect(getMe.execute(session.user.id)).rejects.toThrow(AuthAccountSuspendedError);
    await expect(getMe.execute('missing-id')).rejects.toThrow(AuthUnauthorizedError);

    const logout = new LogoutUserUseCase(tokenService, revocation);
    const res1 = await logout.execute(session.accessToken);
    expect(res1.revoked).toBe(true);
    const res2 = await logout.execute(null);
    expect(res2.revoked).toBe(false);
  });
});
