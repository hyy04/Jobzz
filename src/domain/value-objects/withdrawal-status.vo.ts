import { DomainError } from '../../shared/errors/domain.error';

export type WithdrawalStatusType = 'PENDING_PAYOUT' | 'PAID' | 'REJECTED';

export class InvalidWithdrawalStatusError extends DomainError {
  readonly errorCode = 'INVALID_WITHDRAWAL_STATUS';
  readonly statusCode = 400;
  constructor(status: string) {
    super(`Trạng thái yêu cầu rút tiền [${status}] không hợp lệ.`);
  }
}

/**
 * Value Object biểu diễn và quản lý trạng thái Yêu cầu rút tiền (Withdrawal Status VO)
 * @ears .sdd/features/wallet-and-withdrawal/SPEC.md#32-vong-doi-trang-thai-yeu-cau-rut-tien
 */
export class WithdrawalStatus {
  public static readonly PENDING_PAYOUT: WithdrawalStatusType = 'PENDING_PAYOUT';
  public static readonly PAID: WithdrawalStatusType = 'PAID';
  public static readonly REJECTED: WithdrawalStatusType = 'REJECTED';

  private readonly _value: WithdrawalStatusType;

  private constructor(value: WithdrawalStatusType) {
    this._value = value;
  }

  public static create(value: string): WithdrawalStatus {
    const upper = (value || '').toUpperCase().trim();
    if (upper !== 'PENDING_PAYOUT' && upper !== 'PAID' && upper !== 'REJECTED') {
      throw new InvalidWithdrawalStatusError(value);
    }
    return new WithdrawalStatus(upper as WithdrawalStatusType);
  }

  public getValue(): WithdrawalStatusType {
    return this._value;
  }

  public isPendingPayout(): boolean {
    return this._value === 'PENDING_PAYOUT';
  }

  public isPaid(): boolean {
    return this._value === 'PAID';
  }

  public isRejected(): boolean {
    return this._value === 'REJECTED';
  }

  public equals(other: WithdrawalStatus): boolean {
    if (!other) return false;
    return this._value === other.getValue();
  }

  public toString(): string {
    return this._value;
  }
}
