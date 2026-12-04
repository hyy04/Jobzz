import crypto from 'crypto';
import { PublicUserProfile, UserAccount } from '../domain/entities/user-account.entity';
import { UserRepositoryPort } from './ports/user-repository.port';
import { PasswordHasherPort } from './ports/password-hasher.port';

export interface BootstrapAdminInput {
  email: string;
  password: string;
  fullName: string;
}

/**
 * Use case khởi tạo / đồng bộ tài khoản Quản trị viên (ADMIN) từ cấu hình môi trường an toàn
 * @ears .sdd/features/user-auth/SPEC.md#REQ-AUTH-009
 */
export class BootstrapAdminUseCase {
  constructor(
    private readonly userRepository: UserRepositoryPort,
    private readonly passwordHasher: PasswordHasherPort
  ) {}

  /**
   * @ears .sdd/features/user-auth/SPEC.md#REQ-AUTH-009
   */
  public async execute(input: BootstrapAdminInput): Promise<PublicUserProfile> {
    const passwordHash = await this.passwordHasher.hash(input.password);
    const admin = UserAccount.createAdmin({
      id: `adm-${crypto.randomUUID()}`,
      email: input.email,
      fullName: input.fullName,
      passwordHash,
    });

    const saved = await this.userRepository.upsertAdmin(admin);
    return saved.toPublicProfile();
  }
}
