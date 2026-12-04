import { describe, it, expect } from 'vitest';
import { UserAccount } from '../../../../src/domain/entities/user-account.entity';
import { LoginIdentifier } from '../../../../src/domain/value-objects/login-identifier.vo';
import { UserRole } from '../../../../src/domain/value-objects/user-role.vo';
import { AccountStatus } from '../../../../src/domain/value-objects/account-status.vo';
import { AuthValidationError } from '../../../../src/shared/errors/auth-errors';
import { maskEmail, maskPhone, sanitizeAuthPayloadForLog } from '../../../../src/shared/utils/pii-masker';

describe('T001-AUTH: Domain UserAccount, VOs & PII Masker', () => {
  const validHash = 'scrypt$0123456789abcdef0123456789abcdef$deadbeefdeadbeefdeadbeefdeadbeef';

  it('Tạo tài khoản WORKER bằng email hợp lệ và chuẩn hóa chữ thường (REQ-AUTH-001, INV-AUTH-02)', () => {
    const user = UserAccount.createWorker({
      id: 'usr-001',
      email: '  Worker.Test@Example.COM ',
      fullName: 'Nguyễn Văn A',
      passwordHash: validHash,
    });

    expect(user.role.isWorker()).toBe(true);
    expect(user.isActive()).toBe(true);
    expect(user.email).toBe('worker.test@example.com');
    expect(user.phone).toBeNull();

    const profile = user.toPublicProfile();
    expect(profile.role).toBe('WORKER');
    expect(profile).not.toHaveProperty('passwordHash');
    expect(profile).not.toHaveProperty('password_hash');
  });

  it('Tạo tài khoản WORKER bằng số điện thoại VN và chuẩn hóa +84 về 0 (REQ-AUTH-001)', () => {
    const user = UserAccount.createWorker({
      id: 'usr-002',
      phone: '+84 912-345-678',
      fullName: 'Trần Thị B',
      passwordHash: validHash,
    });

    expect(user.phone).toBe('0912345678');
    expect(user.email).toBeNull();
  });

  it('Từ chối khi thiếu cả email và số điện thoại (INV-AUTH-01, REQ-AUTH-002)', () => {
    expect(() =>
      UserAccount.createWorker({
        id: 'usr-003',
        email: '',
        phone: '',
        fullName: 'Người Dùng Mới',
        passwordHash: validHash,
      })
    ).toThrow(AuthValidationError);
  });

  it('Từ chối khi họ tên quá ngắn hoặc email/SĐT sai định dạng (REQ-AUTH-002)', () => {
    expect(() =>
      UserAccount.createWorker({
        id: 'usr-004',
        email: 'a@b.vn',
        fullName: 'A',
        passwordHash: validHash,
      })
    ).toThrow(AuthValidationError);

    expect(() => LoginIdentifier.normalizeEmail('not-an-email')).toThrow(AuthValidationError);
    expect(() => LoginIdentifier.normalizePhone('12345')).toThrow(AuthValidationError);
  });

  it('Tạo tài khoản ADMIN tách biệt và hỗ trợ suspend/activate', () => {
    const admin = UserAccount.createAdmin({
      id: 'adm-001',
      email: 'ADMIN@Jobzz.vn',
      fullName: 'Quản Trị Viên',
      passwordHash: validHash,
    });

    expect(admin.role.isAdmin()).toBe(true);
    expect(admin.email).toBe('admin@jobzz.vn');
    admin.suspend();
    expect(admin.isActive()).toBe(false);
    expect(admin.getStatus().isSuspended()).toBe(true);
    admin.activate();
    expect(admin.isActive()).toBe(true);
  });

  it('Kiểm tra UserRole, AccountStatus và LoginIdentifier.parse', () => {
    expect(UserRole.create('worker').isWorker()).toBe(true);
    expect(() => UserRole.create('SUPERADMIN')).toThrow(AuthValidationError);
    expect(AccountStatus.create('suspended').isSuspended()).toBe(true);
    expect(() => AccountStatus.create('DELETED')).toThrow(AuthValidationError);
    expect(LoginIdentifier.parse('0987654321').kind).toBe('PHONE');
    expect(LoginIdentifier.parse('Test@Jobzz.io').kind).toBe('EMAIL');
  });

  it('PII masker che dấu email, số điện thoại, mật khẩu và token đúng chuẩn (NFR-SEC-03)', () => {
    expect(maskEmail('worker01@gmail.com')).toBe('wor***@gmail.com');
    expect(maskPhone('0912345678')).toBe('***-***-5678');
    const safe = sanitizeAuthPayloadForLog({
      email: 'worker01@gmail.com',
      phone: '0912345678',
      password: 'SecretPassword123',
      access_token: 'eyJhbGciOiJIUzI1NiJ9.payload.sig',
    });
    expect(safe.password).toBe('[REDACTED]');
    expect(safe.access_token).toBe('[TOKEN]');
    expect(safe.email).toBe('wor***@gmail.com');
    expect(safe.phone).toBe('***-***-5678');
  });
});
