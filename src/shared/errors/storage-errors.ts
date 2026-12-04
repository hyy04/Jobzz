import { DomainError } from './domain.error';

/**
 * Lỗi khi tải tệp bằng chứng lên dịch vụ lưu trữ đám mây thất bại
 * @ears .sdd/features/production-readiness/SPEC.md#REQ-PROD-004
 */
export class StorageUploadError extends DomainError {
  readonly errorCode = 'STORAGE_UPLOAD_FAILED';
  readonly statusCode = 502;

  constructor(
    message = 'Không thể tải ảnh bằng chứng lên kho lưu trữ đám mây. Vui lòng thử lại sau.'
  ) {
    super(message);
  }
}

/**
 * Lỗi cấu hình lưu trữ không hợp lệ hoặc thiếu nửa vời lúc khởi động (fail-fast)
 * @ears .sdd/features/production-readiness/SPEC.md#REQ-PROD-006
 */
export class StorageConfigError extends DomainError {
  readonly errorCode = 'STORAGE_CONFIG_ERROR';
  readonly statusCode = 500;

  constructor(message = 'Cấu hình dịch vụ lưu trữ đám mây không hợp lệ.') {
    super(message);
  }
}

/**
 * Lỗi cấu hình runtime (ví dụ TRUST_PROXY) không hợp lệ lúc khởi động (fail-fast)
 * @ears .sdd/features/production-readiness/SPEC.md#REQ-PROD-009
 */
export class RuntimeConfigError extends DomainError {
  readonly errorCode = 'RUNTIME_CONFIG_ERROR';
  readonly statusCode = 500;

  constructor(message = 'Cấu hình môi trường vận hành không hợp lệ.') {
    super(message);
  }
}
