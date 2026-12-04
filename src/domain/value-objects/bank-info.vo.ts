import { DomainError } from '../../shared/errors/domain.error';

export class InvalidBankAccountInfoError extends DomainError {
  readonly errorCode = 'INVALID_BANK_ACCOUNT_INFO';
  readonly statusCode = 400;
  constructor(message = 'Thông tin tài khoản ngân hàng không hợp lệ (Tên ngân hàng, số tài khoản hoặc tên chủ tài khoản).') {
    super(message);
  }
}

export interface BankInfoProps {
  bankName: string;
  accountNumber: string;
  accountHolderName: string;
}

/**
 * Value Object lưu trữ và kiểm thực thông tin thụ hưởng tài khoản ngân hàng (REQ-WAW-009)
 * @ears .sdd/features/wallet-and-withdrawal/SPEC.md#REQ-WAW-009
 */
export class BankInfo {
  private readonly _bankName: string;
  private readonly _accountNumber: string;
  private readonly _accountHolderName: string;

  private constructor(bankName: string, accountNumber: string, accountHolderName: string) {
    this._bankName = bankName;
    this._accountNumber = accountNumber;
    this._accountHolderName = accountHolderName;
  }

  public static create(props: BankInfoProps): BankInfo {
    const rawBank = props.bankName ? props.bankName.trim() : '';
    const rawNumber = props.accountNumber ? props.accountNumber.trim().replace(/\s+/g, '') : '';
    const rawName = props.accountHolderName ? props.accountHolderName.trim().toUpperCase() : '';

    if (rawBank.length < 2 || rawBank.length > 100) {
      throw new InvalidBankAccountInfoError('Tên ngân hàng thụ hưởng phải từ 2 đến 100 ký tự.');
    }

    // Số tài khoản từ 6 đến 25 chữ số
    if (!/^\d{6,25}$/.test(rawNumber)) {
      throw new InvalidBankAccountInfoError('Số tài khoản ngân hàng phải gồm từ 6 đến 25 chữ số, không chứa ký tự đặc biệt.');
    }

    if (rawName.length < 3 || rawName.length > 150) {
      throw new InvalidBankAccountInfoError('Tên chủ tài khoản thụ hưởng phải từ 3 đến 150 ký tự.');
    }

    return new BankInfo(rawBank, rawNumber, rawName);
  }

  public get bankName(): string { return this._bankName; }
  public get accountNumber(): string { return this._accountNumber; }
  public get accountHolderName(): string { return this._accountHolderName; }

  public equals(other: BankInfo): boolean {
    if (!other) return false;
    return (
      this._bankName === other.bankName &&
      this._accountNumber === other.accountNumber &&
      this._accountHolderName === other.accountHolderName
    );
  }

  public toJSON() {
    return {
      bank_name: this._bankName,
      account_number: this._accountNumber,
      account_holder_name: this._accountHolderName,
    };
  }
}

