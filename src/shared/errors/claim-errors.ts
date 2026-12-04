import { DomainError } from './domain.error';

/**
 * Các lỗi miền nghiệp vụ cho tính năng browse-and-claim-task & submit-task-proof
 * @ears .sdd/features/browse-and-claim-task/SPEC.md#6-ma-tran-xu-ly-loi-rfc-7807
 * @ears .sdd/features/submit-task-proof/SPEC.md#6-xu-ly-loi--ma-tran-loi-rfc-7807-error-matrix
 */

export class TaskNotAvailableForClaimError extends DomainError {
  readonly errorCode = 'TASK_NOT_AVAILABLE_FOR_CLAIM';
  readonly statusCode = 400;
  constructor(message = 'Nhiệm vụ hiện tại không khả dụng để nhận việc (trạng thái khác ACTIVE).') {
    super(message);
  }
}

export class TaskQuotaExhaustedError extends DomainError {
  readonly errorCode = 'TASK_QUOTA_EXHAUSTED';
  readonly statusCode = 409;
  constructor(message = 'Nhiệm vụ đã hết số lượng suất nhận việc khả dụng.') {
    super(message);
  }
}

export class EmployerCannotClaimOwnTaskError extends DomainError {
  readonly errorCode = 'EMPLOYER_CANNOT_CLAIM_OWN_TASK';
  readonly statusCode = 403;
  constructor(message = 'Người tạo nhiệm vụ không được phép tự nhận việc của chính mình.') {
    super(message);
  }
}

export class WorkerAlreadyClaimedTaskError extends DomainError {
  readonly errorCode = 'WORKER_ALREADY_CLAIMED_TASK';
  readonly statusCode = 409;
  constructor(message = 'Bạn đã có một lượt nhận việc đang thực hiện hoặc đã hoàn thành trên nhiệm vụ này.') {
    super(message);
  }
}

export class UnauthorizedWorkerError extends DomainError {
  readonly errorCode = 'UNAUTHORIZED_WORKER';
  readonly statusCode = 403;
  constructor(message = 'Chỉ tài khoản Người làm (WORKER) mới có quyền nhận việc giữ slot.') {
    super(message);
  }
}

export class ClaimNotFoundError extends DomainError {
  readonly errorCode = 'CLAIM_NOT_FOUND';
  readonly statusCode = 404;
  constructor(message = 'Không tìm thấy thông tin lượt nhận việc yêu cầu.') {
    super(message);
  }
}

export class ClaimAlreadyClosedError extends DomainError {
  readonly errorCode = 'CLAIM_ALREADY_CLOSED';
  readonly statusCode = 400;
  constructor(message = 'Lượt nhận việc đã đóng hoặc không ở trạng thái IN_PROGRESS để thực hiện thao tác này.') {
    super(message);
  }
}

export class InvalidClaimStatusTransitionError extends DomainError {
  readonly errorCode = 'INVALID_CLAIM_STATUS_TRANSITION';
  readonly statusCode = 400;
  constructor(fromStatus: string, toStatus: string) {
    super(`Không thể chuyển đổi trạng thái lượt nhận việc từ [${fromStatus}] sang [${toStatus}].`);
  }
}

// Các lỗi cho tính năng submit-task-proof
export class InvalidFileTypeError extends DomainError {
  readonly errorCode = 'INVALID_FILE_TYPE';
  readonly statusCode = 400;
  constructor(message = 'Định dạng tệp không được hỗ trợ. Chỉ chấp nhận PNG, JPEG, WebP.') {
    super(message);
  }
}

export class FileTooLargeError extends DomainError {
  readonly errorCode = 'FILE_TOO_LARGE';
  readonly statusCode = 413;
  constructor(message = 'Dung lượng tệp vượt quá giới hạn tối đa 5MB.') {
    super(message);
  }
}

export class MissingFileError extends DomainError {
  readonly errorCode = 'MISSING_FILE';
  readonly statusCode = 400;
  constructor(message = 'Không tìm thấy tệp ảnh tải lên trong yêu cầu.') {
    super(message);
  }
}

export class ForbiddenNotClaimOwnerError extends DomainError {
  readonly errorCode = 'FORBIDDEN_NOT_CLAIM_OWNER';
  readonly statusCode = 403;
  constructor(message = 'Bạn không có quyền nộp bằng chứng cho lượt nhận việc của người khác.') {
    super(message);
  }
}

export class ClaimExpiredError extends DomainError {
  readonly errorCode = 'CLAIM_EXPIRED';
  readonly statusCode = 400;
  constructor(message = 'Thời gian giữ slot đã hết hạn. Bạn không thể nộp bài.') {
    super(message);
  }
}

export class ClaimNotInProgressError extends DomainError {
  readonly errorCode = 'CLAIM_NOT_IN_PROGRESS';
  readonly statusCode = 409;
  constructor(message = 'Lượt nhận việc không ở trạng thái IN_PROGRESS để nộp bài.') {
    super(message);
  }
}

export class MissingRequiredProofsError extends DomainError {
  readonly errorCode = 'MISSING_REQUIRED_PROOFS';
  readonly statusCode = 400;
  constructor(message = 'Vui lòng nộp đầy đủ 100% các bằng chứng bắt buộc.') {
    super(message);
  }
}

export class InvalidProofRequirementIdError extends DomainError {
  readonly errorCode = 'INVALID_PROOF_REQUIREMENT_ID';
  readonly statusCode = 400;
  constructor(message = 'Mã yêu cầu bằng chứng không tồn tại trong nhiệm vụ.') {
    super(message);
  }
}

export class InvalidProofValueError extends DomainError {
  readonly errorCode = 'INVALID_PROOF_VALUE';
  readonly statusCode = 400;
  constructor(message = 'Nội dung bằng chứng không hợp lệ (URL ảnh không đúng hoặc văn bản ngoài 1-500 ký tự).') {
    super(message);
  }
}

/**
 * Các lỗi miền nghiệp vụ cho tính năng review-task-submission (Admin Review)
 * @ears .sdd/features/review-task-submission/SPEC.md#6-ma-tran-xu-ly-loi-rfc-7807-error-matrix
 */
export class ClaimAlreadyReviewedError extends DomainError {
  readonly errorCode = 'CLAIM_ALREADY_REVIEWED';
  readonly statusCode = 409;
  constructor(message = 'Bài nộp đã được phê duyệt hoặc từ chối trước đó, không thể xét duyệt lại.') {
    super(message);
  }
}

export class ClaimNotInSubmittedStatusError extends DomainError {
  readonly errorCode = 'CLAIM_NOT_IN_SUBMITTED_STATUS';
  readonly statusCode = 409;
  constructor(message = 'Chỉ có thể xét duyệt bài nộp đang ở trạng thái SUBMITTED.') {
    super(message);
  }
}

export class SubmissionRejectionReasonInvalidError extends DomainError {
  readonly errorCode = 'SUBMISSION_REJECTION_REASON_INVALID';
  readonly statusCode = 400;
  constructor(message = 'Lý do từ chối phải có độ dài từ 10 đến 500 ký tự hợp lệ.') {
    super(message);
  }
}

export class TaskQuotaExceededError extends DomainError {
  readonly errorCode = 'TASK_QUOTA_EXCEEDED';
  readonly statusCode = 409;
  constructor(message = 'Nhiệm vụ đã đạt đủ số lượng bài duyệt thành công (Quota), không thể duyệt thêm bài nộp.') {
    super(message);
  }
}

export class SubmissionNotFoundError extends DomainError {
  readonly errorCode = 'SUBMISSION_NOT_FOUND';
  readonly statusCode = 404;
  constructor(message = 'Không tìm thấy bài nộp hoặc lượt nhận việc yêu cầu.') {
    super(message);
  }
}

/**
 * Các lỗi miền nghiệp vụ cho tính năng wallet-and-withdrawal
 * @ears .sdd/features/wallet-and-withdrawal/SPEC.md#6-xu-ly-loi--ma-tran-loi-rfc-7807
 */
export class InsufficientWalletBalanceError extends DomainError {
  readonly errorCode = 'INSUFFICIENT_WALLET_BALANCE';
  readonly statusCode = 400;
  constructor(balanceOrMessage?: number | string, required?: number) {
    let msg = 'Số dư Xu khả dụng không đủ để thực hiện yêu cầu rút tiền này.';
    if (typeof balanceOrMessage === 'number' && typeof required === 'number') {
      msg = `Số dư khả dụng (${balanceOrMessage.toLocaleString('vi-VN')} Xu) không đủ để rút ${required.toLocaleString('vi-VN')} Xu.`;
    } else if (typeof balanceOrMessage === 'string') {
      msg = balanceOrMessage;
    }
    super(msg);
  }
}

export class MinimumWithdrawalNotMetError extends DomainError {
  readonly errorCode = 'MINIMUM_WITHDRAWAL_NOT_MET';
  readonly statusCode = 400;
  constructor(amountOrMessage?: number | string, min = 10000) {
    let msg = `Hạn mức rút tiền tối thiểu là ${min.toLocaleString('vi-VN')} Xu (tương đương ${min.toLocaleString('vi-VN')} VNĐ).`;
    if (typeof amountOrMessage === 'number') {
      msg = `Số Xu yêu cầu rút (${amountOrMessage.toLocaleString('vi-VN')} Xu) chưa đạt hạn mức tối thiểu (${min.toLocaleString('vi-VN')} Xu).`;
    } else if (typeof amountOrMessage === 'string') {
      msg = amountOrMessage;
    }
    super(msg);
  }
}

export class PendingWithdrawalExistsError extends DomainError {
  readonly errorCode = 'PENDING_WITHDRAWAL_EXISTS';
  readonly statusCode = 409;
  constructor(workerIdOrMessage?: string, pendingId?: string) {
    let msg = 'Bạn đang có một yêu cầu rút tiền đang chờ xử lý. Vui lòng đợi hoàn tất trước khi tạo lệnh mới.';
    if (workerIdOrMessage && pendingId) {
      msg = `Người làm [${workerIdOrMessage}] đang có một yêu cầu rút tiền [${pendingId}] đang chờ xử lý.`;
    } else if (workerIdOrMessage) {
      msg = workerIdOrMessage;
    }
    super(msg);
  }
}

export class WithdrawalAlreadyProcessedError extends DomainError {
  readonly errorCode = 'WITHDRAWAL_ALREADY_PROCESSED';
  readonly statusCode = 409;
  constructor(idOrMessage?: string, currentStatus?: string) {
    let msg = 'Yêu cầu rút tiền này đã được xử lý trước đó, không thể thao tác lại.';
    if (idOrMessage && currentStatus) {
      msg = `Yêu cầu rút tiền [${idOrMessage}] đã ở trạng thái [${currentStatus}], không thể xử lý lại.`;
    } else if (idOrMessage) {
      msg = idOrMessage;
    }
    super(msg);
  }
}

export class WithdrawalValidationError extends DomainError {
  readonly errorCode = 'VALIDATION_ERROR';
  readonly statusCode = 400;
  constructor(message: string) {
    super(message);
  }
}

export class WithdrawalNotFoundError extends DomainError {
  readonly errorCode = 'WITHDRAWAL_NOT_FOUND';
  readonly statusCode = 404;
  constructor(message = 'Không tìm thấy thông tin yêu cầu rút tiền yêu cầu.') {
    super(message);
  }
}

export class InvalidRejectionReasonError extends DomainError {
  readonly errorCode = 'INVALID_REJECTION_REASON';
  readonly statusCode = 400;
  constructor(message = 'Lý do từ chối yêu cầu rút tiền phải có độ dài từ 10 đến 500 ký tự.') {
    super(message);
  }
}

