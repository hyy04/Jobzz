import { PublicUserProfile } from '../domain/entities/user-account.entity';
import { AuthAccountSuspendedError, AuthUnauthorizedError } from '../shared/errors/auth-errors';
import { UserRepositoryPort } from './ports/user-repository.port';

/**
 * Use case lấy thông tin hồ sơ người dùng đang đăng nhập (/api/v1/auth/me)
 * @ears .sdd/features/user-auth/SPEC.md#REQ-AUTH-012
 * @ears .sdd/features/user-auth/SPEC.md#REQ-AUTH-013
 */
export class GetCurrentUserUseCase {
  constructor(private readonly userRepository: UserRepositoryPort) {}

  /**
   * @ears .sdd/features/user-auth/SPEC.md#REQ-AUTH-012..013
   */
  public async execute(userId: string): Promise<PublicUserProfile> {
    if (!userId) {
      throw new AuthUnauthorizedError();
    }

    const user = await this.userRepository.findById(userId);
    if (!user) {
      throw new AuthUnauthorizedError();
    }

    if (!user.isActive()) {
      throw new AuthAccountSuspendedError();
    }

    return user.toPublicProfile();
  }
}
