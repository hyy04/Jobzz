import { AuthValidationError } from '../../shared/errors/auth-errors';

export type UserRoleType = 'WORKER' | 'ADMIN';

/**
 * Value Object định danh vai trò người dùng hệ thống (WORKER | ADMIN)
 * @ears .sdd/features/user-auth/SPEC.md#REQ-AUTH-004
 */
export class UserRole {
  private static readonly ALLOWED: readonly UserRoleType[] = ['WORKER', 'ADMIN'];

  private constructor(private readonly value: UserRoleType) {}

  public static create(raw: string): UserRole {
    const normalized = (raw || '').trim().toUpperCase() as UserRoleType;
    if (!UserRole.ALLOWED.includes(normalized)) {
      throw new AuthValidationError('Vai trò người dùng không hợp lệ (chỉ chấp nhận WORKER hoặc ADMIN).');
    }
    return new UserRole(normalized);
  }

  public static worker(): UserRole {
    return new UserRole('WORKER');
  }

  public static admin(): UserRole {
    return new UserRole('ADMIN');
  }

  public getValue(): UserRoleType {
    return this.value;
  }

  public isWorker(): boolean {
    return this.value === 'WORKER';
  }

  public isAdmin(): boolean {
    return this.value === 'ADMIN';
  }
}
