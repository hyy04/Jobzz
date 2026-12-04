import { UserRole } from '../value-objects/user-role.vo';
import { AccountStatus } from '../value-objects/account-status.vo';
import { LoginIdentifier } from '../value-objects/login-identifier.vo';
import { AuthValidationError } from '../../shared/errors/auth-errors';

export interface UserAccountProps {
  id: string;
  email: string | null;
  phone: string | null;
  fullName: string;
  passwordHash: string;
  role: UserRole;
  status: AccountStatus;
  createdAt: Date;
  updatedAt: Date;
}

export interface PublicUserProfile {
  id: string;
  full_name: string;
  email: string | null;
  phone: string | null;
  role: string;
  status: string;
  created_at: string;
}

/**
 * Thực thể miền Tài khoản Người dùng (Worker & Admin)
 * Invariant INV-AUTH-01: Bắt buộc có email hoặc phone (ít nhất 1 định danh)
 * Invariant INV-AUTH-02: createWorker() luôn cố định vai trò WORKER
 * Invariant INV-AUTH-03: toPublicProfile() không bao giờ phơi bày passwordHash
 * @ears .sdd/features/user-auth/SPEC.md#REQ-AUTH-001..004
 * @ears .sdd/features/user-auth/SPEC.md#INV-AUTH-01..03
 */
export class UserAccount {
  public readonly id: string;
  public readonly email: string | null;
  public readonly phone: string | null;
  public readonly fullName: string;
  private passwordHash: string;
  public readonly role: UserRole;
  private status: AccountStatus;
  public readonly createdAt: Date;
  private updatedAt: Date;

  private constructor(props: UserAccountProps) {
    this.id = props.id;
    this.email = props.email;
    this.phone = props.phone;
    this.fullName = props.fullName;
    this.passwordHash = props.passwordHash;
    this.role = props.role;
    this.status = props.status;
    this.createdAt = props.createdAt;
    this.updatedAt = props.updatedAt;
  }

  private static validateCommon(params: {
    email?: string | null;
    phone?: string | null;
    fullName: string;
    passwordHash: string;
  }): { email: string | null; phone: string | null; fullName: string } {
    const fullName = (params.fullName || '').trim();
    if (fullName.length < 2 || fullName.length > 100) {
      throw new AuthValidationError('Họ tên phải có độ dài từ 2 đến 100 ký tự.');
    }

    const email = params.email && params.email.trim() !== ''
      ? LoginIdentifier.normalizeEmail(params.email)
      : null;
    const phone = params.phone && params.phone.trim() !== ''
      ? LoginIdentifier.normalizePhone(params.phone)
      : null;

    if (!email && !phone) {
      throw new AuthValidationError('Bắt buộc cung cấp ít nhất một định danh: email hoặc số điện thoại.');
    }

    if (!params.passwordHash || params.passwordHash.trim().length < 16) {
      throw new AuthValidationError('Mã băm mật khẩu không hợp lệ.');
    }

    return { email, phone, fullName };
  }

  public static createWorker(params: {
    id: string;
    email?: string | null;
    phone?: string | null;
    fullName: string;
    passwordHash: string;
    now?: Date;
  }): UserAccount {
    const validated = UserAccount.validateCommon(params);
    const now = params.now || new Date();
    return new UserAccount({
      id: params.id,
      email: validated.email,
      phone: validated.phone,
      fullName: validated.fullName,
      passwordHash: params.passwordHash,
      role: UserRole.worker(),
      status: AccountStatus.active(),
      createdAt: now,
      updatedAt: now,
    });
  }

  public static createAdmin(params: {
    id: string;
    email: string;
    fullName: string;
    passwordHash: string;
    now?: Date;
  }): UserAccount {
    const validated = UserAccount.validateCommon({
      email: params.email,
      phone: null,
      fullName: params.fullName,
      passwordHash: params.passwordHash,
    });
    const now = params.now || new Date();
    return new UserAccount({
      id: params.id,
      email: validated.email,
      phone: null,
      fullName: validated.fullName,
      passwordHash: params.passwordHash,
      role: UserRole.admin(),
      status: AccountStatus.active(),
      createdAt: now,
      updatedAt: now,
    });
  }

  public static reconstitute(props: UserAccountProps): UserAccount {
    return new UserAccount(props);
  }

  public getPasswordHash(): string {
    return this.passwordHash;
  }

  public getStatus(): AccountStatus {
    return this.status;
  }

  public getUpdatedAt(): Date {
    return this.updatedAt;
  }

  public isActive(): boolean {
    return this.status.isActive();
  }

  public suspend(now = new Date()): void {
    this.status = AccountStatus.suspended();
    this.updatedAt = now;
  }

  public activate(now = new Date()): void {
    this.status = AccountStatus.active();
    this.updatedAt = now;
  }

  public toPublicProfile(): PublicUserProfile {
    return {
      id: this.id,
      full_name: this.fullName,
      email: this.email,
      phone: this.phone,
      role: this.role.getValue(),
      status: this.status.getValue(),
      created_at: this.createdAt.toISOString(),
    };
  }
}
