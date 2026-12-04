import { LoginIdentifier } from '../domain/value-objects/login-identifier.vo';
import {
  AuthAccountSuspendedError,
  AuthInvalidCredentialsError,
  AuthTooManyAttemptsError,
} from '../shared/errors/auth-errors';
import { UserRepositoryPort } from './ports/user-repository.port';
import { PasswordHasherPort } from './ports/password-hasher.port';
import { TokenServicePort } from './ports/token-service.port';
import { LoginThrottlePort } from './ports/login-throttle.port';
import { AuthSessionOutput, WORKER_SESSION_TTL_SECONDS } from './register-worker.usecase';

export interface LoginInput {
  identifier: string;
  password: string;
  clientIp: string;
}

/**
 * Use case đăng nhập dành cho Người làm (WORKER) kèm chống brute-force & timing attack
 * @ears .sdd/features/user-auth/SPEC.md#REQ-AUTH-005..008
 */
export class LoginWorkerUseCase {
  constructor(
    private readonly userRepository: UserRepositoryPort,
    private readonly passwordHasher: PasswordHasherPort,
    private readonly tokenService: TokenServicePort,
    private readonly loginThrottle: LoginThrottlePort
  ) {}

  /**
   * @ears .sdd/features/user-auth/SPEC.md#REQ-AUTH-005..008
   */
  public async execute(input: LoginInput): Promise<AuthSessionOutput> {
    const parsed = LoginIdentifier.parse(input.identifier);
    const throttleKey = `worker:${parsed.value}:${input.clientIp || 'unknown'}`;

    if (await this.loginThrottle.isBlocked(throttleKey)) {
      throw new AuthTooManyAttemptsError();
    }

    const user = await this.userRepository.findByIdentifier(parsed.value);
    const hashToCheck = user ? user.getPasswordHash() : this.passwordHasher.getDummyHash();
    const passwordOk = await this.passwordHasher.verify(input.password, hashToCheck);

    if (!user || !passwordOk || !user.role.isWorker()) {
      await this.loginThrottle.recordFailure(throttleKey);
      throw new AuthInvalidCredentialsError();
    }

    if (!user.isActive()) {
      throw new AuthAccountSuspendedError();
    }

    await this.loginThrottle.reset(throttleKey);

    const signed = this.tokenService.sign(
      { sub: user.id, role: user.role.getValue() },
      WORKER_SESSION_TTL_SECONDS
    );

    return {
      user: user.toPublicProfile(),
      accessToken: signed.token,
      expiresInSeconds: WORKER_SESSION_TTL_SECONDS,
    };
  }
}
