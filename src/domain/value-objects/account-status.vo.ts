import { AuthValidationError } from '../../shared/errors/auth-errors';

export type AccountStatusType = 'ACTIVE' | 'SUSPENDED';

/**
 * Value Object trạng thái tài khoản (ACTIVE | SUSPENDED)
 * @ears .sdd/features/user-auth/SPEC.md#REQ-AUTH-007
 */
export class AccountStatus {
  private static readonly ALLOWED: readonly AccountStatusType[] = ['ACTIVE', 'SUSPENDED'];

  private constructor(private readonly value: AccountStatusType) {}

  public static create(raw: string): AccountStatus {
    const normalized = (raw || '').trim().toUpperCase() as AccountStatusType;
    if (!AccountStatus.ALLOWED.includes(normalized)) {
      throw new AuthValidationError('Trạng thái tài khoản không hợp lệ (chỉ chấp nhận ACTIVE hoặc SUSPENDED).');
    }
    return new AccountStatus(normalized);
  }

  public static active(): AccountStatus {
    return new AccountStatus('ACTIVE');
  }

  public static suspended(): AccountStatus {
    return new AccountStatus('SUSPENDED');
  }

  public getValue(): AccountStatusType {
    return this.value;
  }

  public isActive(): boolean {
    return this.value === 'ACTIVE';
  }

  public isSuspended(): boolean {
    return this.value === 'SUSPENDED';
  }
}
