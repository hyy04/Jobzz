import { LoginIdentifier } from '../domain/value-objects/login-identifier.vo';
import {
  AuthAccountSuspendedError,
  AuthInvalidCredentialsError,
  AuthTooManyAttemptsError,
} from '../shared/errors/auth-errors';
import { UserRepositoryPort } from './ports/user-repository.port';
import { PasswordHasherPort } from './ports/password-hasher.port';
import { TokenServicePort } from './ports/token-service.port';
import { TokenRevocationPort } from './ports/token-revocation.port';
import { LoginThrottlePort } from './ports/login-throttle.port';
import { AuthSessionOutput } from './register-worker.usecase';

export const ADMIN_SESSION_TTL_SECONDS = 8 * 60 * 60; // 8 giờ

export interface LoginAdminInput {
  identifier: string;
  password: string;
  clientIp: string;
  previousToken?: string | null;
}

/**
 * Use case đăng nhập dành riêng cho Quản trị viên (ADMIN) qua cổng /admin
 * @ears .sdd/features/user-auth/SPEC.md#REQ-AUTH-010
 * @ears .sdd/features/user-auth/SPEC.md#REQ-AUTH-011
 */
export class LoginAdminUseCase {
  constructor(
    private readonly userRepository: UserRepositoryPort,
    private readonly passwordHasher: PasswordHasherPort,
    private readonly tokenService: TokenServicePort,
    private readonly tokenRevocation: TokenRevocationPort,
    private readonly loginThrottle: LoginThrottlePort
  ) {}

  /**
   * @ears .sdd/features/user-auth/SPEC.md#REQ-AUTH-010..011
   */
  public async execute(input: LoginAdminInput): Promise<AuthSessionOutput> {
    const parsed = LoginIdentifier.parse(input.identifier);
    const throttleKey = `admin:${parsed.value}:${input.clientIp || 'unknown'}`;

    if (await this.loginThrottle.isBlocked(throttleKey)) {
      throw new AuthTooManyAttemptsError();
    }

    const user = await this.userRepository.findByIdentifier(parsed.value);
    const hashToCheck = user ? user.getPasswordHash() : this.passwordHasher.getDummyHash();
    const passwordOk = await this.passwordHasher.verify(input.password, hashToCheck);

    if (!user || !passwordOk || !user.role.isAdmin()) {
      await this.loginThrottle.recordFailure(throttleKey);
      throw new AuthInvalidCredentialsError();
    }

    if (!user.isActive()) {
      throw new AuthAccountSuspendedError();
    }

    // Thu hồi phiên cũ (nếu có) trước khi cấp phiên Admin mới
    if (input.previousToken) {
      const oldClaims = this.tokenService.verify(input.previousToken);
      if (oldClaims) {
        await this.tokenRevocation.revoke(oldClaims.jti, new Date(oldClaims.exp * 1000));
      }
    }

    await this.loginThrottle.reset(throttleKey);

    const signed = this.tokenService.sign(
      { sub: user.id, role: user.role.getValue() },
      ADMIN_SESSION_TTL_SECONDS
    );

    return {
      user: user.toPublicProfile(),
      accessToken: signed.token,
      expiresInSeconds: ADMIN_SESSION_TTL_SECONDS,
    };
  }
}
