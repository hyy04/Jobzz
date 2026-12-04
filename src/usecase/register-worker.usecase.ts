import crypto from 'crypto';
import { PublicUserProfile, UserAccount } from '../domain/entities/user-account.entity';
import { LoginIdentifier } from '../domain/value-objects/login-identifier.vo';
import { AuthIdentifierExistsError, AuthValidationError } from '../shared/errors/auth-errors';
import { UserRepositoryPort } from './ports/user-repository.port';
import { PasswordHasherPort } from './ports/password-hasher.port';
import { TokenServicePort } from './ports/token-service.port';

export const WORKER_SESSION_TTL_SECONDS = 24 * 60 * 60; // 24 giờ
const PASSWORD_HAS_LETTER = /[a-zA-Z]/;
const PASSWORD_HAS_DIGIT = /\d/;

export interface RegisterWorkerInput {
  fullName: string;
  email?: string | null;
  phone?: string | null;
  password: string;
}

export interface AuthSessionOutput {
  user: PublicUserProfile;
  accessToken: string;
  expiresInSeconds: number;
}

/**
 * Use case đăng ký tài khoản Người làm (WORKER) mới và tự động cấp phiên
 * @ears .sdd/features/user-auth/SPEC.md#REQ-AUTH-001
 * @ears .sdd/features/user-auth/SPEC.md#REQ-AUTH-002
 * @ears .sdd/features/user-auth/SPEC.md#REQ-AUTH-003
 * @ears .sdd/features/user-auth/SPEC.md#REQ-AUTH-004
 */
export class RegisterWorkerUseCase {
  constructor(
    private readonly userRepository: UserRepositoryPort,
    private readonly passwordHasher: PasswordHasherPort,
    private readonly tokenService: TokenServicePort
  ) {}

  private validatePassword(password: string): void {
    if (
      typeof password !== 'string' ||
      password.length < 8 ||
      password.length > 128 ||
      !PASSWORD_HAS_LETTER.test(password) ||
      !PASSWORD_HAS_DIGIT.test(password)
    ) {
      throw new AuthValidationError(
        'Mật khẩu phải từ 8 đến 128 ký tự và chứa ít nhất 1 chữ cái cùng 1 chữ số.'
      );
    }
  }

  /**
   * @ears .sdd/features/user-auth/SPEC.md#REQ-AUTH-001..004
   */
  public async execute(input: RegisterWorkerInput): Promise<AuthSessionOutput> {
    this.validatePassword(input.password);

    const normalizedEmail =
      input.email && input.email.trim() !== '' ? LoginIdentifier.normalizeEmail(input.email) : null;
    const normalizedPhone =
      input.phone && input.phone.trim() !== '' ? LoginIdentifier.normalizePhone(input.phone) : null;

    if (!normalizedEmail && !normalizedPhone) {
      throw new AuthValidationError('Vui lòng cung cấp ít nhất email hoặc số điện thoại.');
    }

    if (normalizedEmail && (await this.userRepository.findByEmail(normalizedEmail))) {
      throw new AuthIdentifierExistsError();
    }
    if (normalizedPhone && (await this.userRepository.findByPhone(normalizedPhone))) {
      throw new AuthIdentifierExistsError();
    }

    const passwordHash = await this.passwordHasher.hash(input.password);
    const user = UserAccount.createWorker({
      id: `usr-${crypto.randomUUID()}`,
      email: normalizedEmail,
      phone: normalizedPhone,
      fullName: input.fullName,
      passwordHash,
    });

    await this.userRepository.save(user);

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
