import { DomainError } from './domain.error';

/**
 * Các lỗi miền nghiệp vụ cho hệ thống Xác thực và Phân quyền (user-auth)
 * @ears .sdd/features/user-auth/SPEC.md#6-hop-dong-xu-ly-loi-error-handling-contract--eng-02
 */

export class AuthValidationError extends DomainError {
  readonly errorCode = 'VALIDATION_ERROR';
  readonly statusCode = 400;
  constructor(message = 'Dữ liệu xác thực không hợp lệ.') {
    super(message);
  }
}

export class AuthInvalidCredentialsError extends DomainError {
  readonly errorCode = 'AUTH_INVALID_CREDENTIALS';
  readonly statusCode = 401;
  constructor(message = 'Thông tin đăng nhập không chính xác.') {
    super(message);
  }
}

export class AuthUnauthorizedError extends DomainError {
  readonly errorCode = 'AUTH_UNAUTHORIZED';
  readonly statusCode = 401;
  constructor(message = 'Phiên đăng nhập không hợp lệ hoặc đã hết hạn. Vui lòng đăng nhập lại.') {
    super(message);
  }
}

export class AuthAccountSuspendedError extends DomainError {
  readonly errorCode = 'AUTH_ACCOUNT_SUSPENDED';
  readonly statusCode = 403;
  constructor(message = 'Tài khoản của bạn hiện đang bị tạm khóa.') {
    super(message);
  }
}

export class AuthIdentifierExistsError extends DomainError {
  readonly errorCode = 'AUTH_IDENTIFIER_EXISTS';
  readonly statusCode = 409;
  constructor(message = 'Email hoặc số điện thoại này đã được đăng ký bởi tài khoản khác.') {
    super(message);
  }
}

export class AuthTooManyAttemptsError extends DomainError {
  readonly errorCode = 'AUTH_TOO_MANY_ATTEMPTS';
  readonly statusCode = 429;
  constructor(message = 'Bạn đã đăng nhập sai quá nhiều lần. Vui lòng thử lại sau 15 phút.') {
    super(message);
  }
}

export class AuthConfigError extends DomainError {
  readonly errorCode = 'AUTH_CONFIGURATION_ERROR';
  readonly statusCode = 500;
  constructor(message = 'Thiếu cấu hình bảo mật bắt buộc cho hệ thống xác thực.') {
    super(message);
  }
}
