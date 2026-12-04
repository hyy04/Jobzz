import { AuthValidationError } from '../../shared/errors/auth-errors';

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const VN_OR_INTL_PHONE_REGEX = /^(\+84[35789]\d{8}|0[35789]\d{8}|\+[1-9]\d{8,14})$/;

export type IdentifierKind = 'EMAIL' | 'PHONE';

/**
 * Value Object chuẩn hóa và kiểm định định danh đăng nhập (Email hoặc Số điện thoại)
 * @ears .sdd/features/user-auth/SPEC.md#REQ-AUTH-001
 * @ears .sdd/features/user-auth/SPEC.md#REQ-AUTH-002
 */
export class LoginIdentifier {
  private constructor(
    public readonly kind: IdentifierKind,
    public readonly value: string
  ) {}

  public static normalizeEmail(raw: string): string {
    const normalized = (raw || '').trim().toLowerCase();
    if (!normalized || normalized.length > 254 || !EMAIL_REGEX.test(normalized)) {
      throw new AuthValidationError('Địa chỉ email không đúng định dạng hợp lệ.');
    }
    return normalized;
  }

  public static normalizePhone(raw: string): string {
    const compact = (raw || '').trim().replace(/[\s\-().]/g, '');
    if (!compact || compact.length > 20 || !VN_OR_INTL_PHONE_REGEX.test(compact)) {
      throw new AuthValidationError('Số điện thoại không hợp lệ (ví dụ: 0912345678 hoặc +84912345678).');
    }
    // Chuẩn hóa +84 về 0xxxxxxxxx cho số VN để đồng nhất tra cứu & chống trùng lặp
    if (compact.startsWith('+84') && compact.length === 12) {
      return `0${compact.slice(3)}`;
    }
    return compact;
  }

  public static fromEmail(raw: string): LoginIdentifier {
    return new LoginIdentifier('EMAIL', LoginIdentifier.normalizeEmail(raw));
  }

  public static fromPhone(raw: string): LoginIdentifier {
    return new LoginIdentifier('PHONE', LoginIdentifier.normalizePhone(raw));
  }

  public static parse(raw: string): LoginIdentifier {
    const trimmed = (raw || '').trim();
    if (!trimmed) {
      throw new AuthValidationError('Vui lòng nhập email hoặc số điện thoại.');
    }
    if (trimmed.includes('@')) {
      return LoginIdentifier.fromEmail(trimmed);
    }
    return LoginIdentifier.fromPhone(trimmed);
  }
}
