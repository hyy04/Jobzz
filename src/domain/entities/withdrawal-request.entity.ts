import { BankInfo } from '../value-objects/bank-info.vo';
import { WithdrawalStatus, WithdrawalStatusType } from '../value-objects/withdrawal-status.vo';
import {
  WithdrawalAlreadyProcessedError,
  InvalidRejectionReasonError,
} from '../../shared/errors/claim-errors';

export interface CreateWithdrawalRequestProps {
  id?: string;
  workerId: string;
  amountCoins: number;
  bankInfo: BankInfo;
  status?: WithdrawalStatusType;
  rejectionReason?: string | null;
  payoutRefCode?: string | null;
  processedBy?: string | null;
  paidAt?: Date | null;
  rejectedAt?: Date | null;
  createdAt?: Date;
  updatedAt?: Date;
}

export interface ReconstituteWithdrawalRequestProps {
  id: string;
  workerId: string;
  amountCoins: number;
  bankInfo: BankInfo;
  status: WithdrawalStatus;
  rejectionReason: string | null;
  payoutRefCode: string | null;
  processedBy: string | null;
  paidAt: Date | null;
  rejectedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

/**
 * Thực thể Yêu cầu rút tiền về Ngân hàng của Worker (Withdrawal Request Entity)
 * Quản lý thông tin chuyển khoản ngân hàng và chu trình trạng thái: PENDING_PAYOUT -> PAID | REJECTED
 * @ears .sdd/features/wallet-and-withdrawal/SPEC.md#REQ-WAW-005..009, REQ-WAW-012..021
 */
export class WithdrawalRequest {
  private _id: string;
  private _workerId: string;
  private _amountCoins: number;
  private _bankInfo: BankInfo;
  private _status: WithdrawalStatus;
  private _rejectionReason: string | null;
  private _payoutRefCode: string | null;
  private _processedBy: string | null;
  private _paidAt: Date | null;
  private _rejectedAt: Date | null;
  private _createdAt: Date;
  private _updatedAt: Date;

  private constructor(props: {
    id: string;
    workerId: string;
    amountCoins: number;
    bankInfo: BankInfo;
    status: WithdrawalStatus;
    rejectionReason: string | null;
    payoutRefCode: string | null;
    processedBy: string | null;
    paidAt: Date | null;
    rejectedAt: Date | null;
    createdAt: Date;
    updatedAt: Date;
  }) {
    this._id = props.id;
    this._workerId = props.workerId;
    this._amountCoins = props.amountCoins;
    this._bankInfo = props.bankInfo;
    this._status = props.status;
    this._rejectionReason = props.rejectionReason;
    this._payoutRefCode = props.payoutRefCode;
    this._processedBy = props.processedBy;
    this._paidAt = props.paidAt;
    this._rejectedAt = props.rejectedAt;
    this._createdAt = props.createdAt;
    this._updatedAt = props.updatedAt;
  }

  public static create(props: CreateWithdrawalRequestProps): WithdrawalRequest {
    const now = props.createdAt || new Date();
    const id = props.id || `wdr-${Date.now()}-${Math.random().toString(36).substring(2, 9)}`;

    return new WithdrawalRequest({
      id,
      workerId: props.workerId,
      amountCoins: props.amountCoins,
      bankInfo: props.bankInfo,
      status: WithdrawalStatus.create(props.status || 'PENDING_PAYOUT'),
      rejectionReason: props.rejectionReason || null,
      payoutRefCode: props.payoutRefCode || null,
      processedBy: props.processedBy || null,
      paidAt: props.paidAt || null,
      rejectedAt: props.rejectedAt || null,
      createdAt: now,
      updatedAt: props.updatedAt || now,
    });
  }

  public static reconstitute(props: ReconstituteWithdrawalRequestProps): WithdrawalRequest {
    return new WithdrawalRequest({
      id: props.id,
      workerId: props.workerId,
      amountCoins: props.amountCoins,
      bankInfo: props.bankInfo,
      status: props.status,
      rejectionReason: props.rejectionReason,
      payoutRefCode: props.payoutRefCode,
      processedBy: props.processedBy,
      paidAt: props.paidAt,
      rejectedAt: props.rejectedAt,
      createdAt: props.createdAt,
      updatedAt: props.updatedAt,
    });
  }

  public get id(): string { return this._id; }
  public get workerId(): string { return this._workerId; }
  public get amountCoins(): number { return this._amountCoins; }
  public get bankInfo(): BankInfo { return this._bankInfo; }
  public get status(): WithdrawalStatus { return this._status; }
  public get rejectionReason(): string | null { return this._rejectionReason; }
  public get payoutRefCode(): string | null { return this._payoutRefCode; }
  public get processedBy(): string | null { return this._processedBy; }
  public get paidAt(): Date | null { return this._paidAt; }
  public get rejectedAt(): Date | null { return this._rejectedAt; }
  public get createdAt(): Date { return this._createdAt; }
  public get updatedAt(): Date { return this._updatedAt; }

  /**
   * Quản trị viên xác nhận đã chuyển khoản ngân hàng thành công (REQ-WAW-012)
   */
  public pay(adminId: string, payoutRefCode?: string | null, now: Date = new Date()): void {
    if (!this._status.isPendingPayout()) {
      throw new WithdrawalAlreadyProcessedError();
    }

    this._status = WithdrawalStatus.create('PAID');
    this._processedBy = adminId;
    this._payoutRefCode = payoutRefCode || null;
    this._paidAt = now;
    this._updatedAt = now;
  }

  /**
   * Quản trị viên từ chối chi trả kèm lý do cụ thể (REQ-WAW-017)
   */
  public reject(adminId: string, rejectionReason: string, now: Date = new Date()): void {
    if (!this._status.isPendingPayout()) {
      throw new WithdrawalAlreadyProcessedError();
    }

    const trimmedReason = rejectionReason ? rejectionReason.trim() : '';
    if (trimmedReason.length < 10 || trimmedReason.length > 500) {
      throw new InvalidRejectionReasonError();
    }

    this._status = WithdrawalStatus.create('REJECTED');
    this._processedBy = adminId;
    this._rejectionReason = trimmedReason;
    this._rejectedAt = now;
    this._updatedAt = now;
  }

  public toJSON() {
    return {
      id: this._id,
      worker_id: this._workerId,
      amount_coins: this._amountCoins,
      bank_name: this._bankInfo.bankName,
      account_number: this._bankInfo.accountNumber,
      account_holder_name: this._bankInfo.accountHolderName,
      status: this._status.getValue(),
      rejection_reason: this._rejectionReason,
      payout_ref_code: this._payoutRefCode,
      processed_by: this._processedBy,
      paid_at: this._paidAt ? this._paidAt.toISOString() : null,
      rejected_at: this._rejectedAt ? this._rejectedAt.toISOString() : null,
      created_at: this._createdAt.toISOString(),
      updated_at: this._updatedAt.toISOString(),
    };
  }
}

