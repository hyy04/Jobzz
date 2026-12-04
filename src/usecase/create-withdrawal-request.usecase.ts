import { WalletPort } from './ports/wallet.port';
import { WithdrawalRequestRepositoryPort } from './ports/withdrawal-request-repository.port';
import { BankInfo } from '../domain/value-objects/bank-info.vo';
import { WithdrawalRequest } from '../domain/entities/withdrawal-request.entity';
import { WalletTransaction } from '../domain/entities/wallet-transaction.entity';
import {
  MinimumWithdrawalNotMetError,
  InsufficientWalletBalanceError,
  PendingWithdrawalExistsError,
} from '../shared/errors/claim-errors';

export interface CreateWithdrawalRequestInput {
  workerId: string;
  amountCoins: number;
  bankName: string;
  accountNumber: string;
  accountHolderName: string;
}

export interface WithdrawalRequestResponseDto {
  id: string;
  workerId: string;
  amountCoins: number;
  bankName: string;
  accountNumber: string;
  accountHolderName: string;
  status: string;
  rejectionReason: string | null;
  payoutRefCode: string | null;
  paidAt: Date | null;
  rejectedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

/**
 * Use case: Worker tạo yêu cầu rút Xu về Ngân hàng
 * Kiểm tra hạn mức tối thiểu (10.000 Xu), số dư khả dụng, không có lệnh chờ trùng, và tạm khóa Xu ngay lập tức
 * @ears .sdd/features/wallet-and-withdrawal/SPEC.md#REQ-WAW-005..009
 */
export class CreateWithdrawalRequestUseCase {
  public static readonly MINIMUM_WITHDRAWAL_COINS = 10000;

  constructor(
    private readonly walletRepo: WalletPort,
    private readonly withdrawalRepo: WithdrawalRequestRepositoryPort
  ) {}

  public async execute(input: CreateWithdrawalRequestInput): Promise<WithdrawalRequestResponseDto> {
    const { workerId, amountCoins, bankName, accountNumber, accountHolderName } = input;

    // 1. Kiểm tra hạn mức tối thiểu
    if (!amountCoins || amountCoins < CreateWithdrawalRequestUseCase.MINIMUM_WITHDRAWAL_COINS) {
      throw new MinimumWithdrawalNotMetError(
        amountCoins || 0,
        CreateWithdrawalRequestUseCase.MINIMUM_WITHDRAWAL_COINS
      );
    }

    // 2. Validate thông tin ngân hàng qua Value Object
    const bankInfo = BankInfo.create({
      bankName,
      accountNumber,
      accountHolderName,
    });

    // 3. Kiểm tra xem Worker có yêu cầu nào đang chờ xử lý (PENDING_PAYOUT) không
    const pendingExisting = await this.withdrawalRepo.findPendingByWorkerId(workerId);
    if (pendingExisting) {
      throw new PendingWithdrawalExistsError(workerId, pendingExisting.id);
    }

    // 4. Lấy ví và kiểm tra số dư khả dụng
    const wallet = await this.walletRepo.getOrCreateWallet(workerId);
    if (wallet.balance < amountCoins) {
      throw new InsufficientWalletBalanceError(wallet.balance, amountCoins);
    }

    // 5. Khấu trừ số dư ví (tạm khóa) và tạo thực thể
    const now = new Date();
    const request = WithdrawalRequest.create({
      workerId,
      amountCoins,
      bankInfo,
      createdAt: now,
    });

    wallet.holdForWithdrawal(amountCoins);

    const transaction = WalletTransaction.create({
      walletId: wallet.id,
      workerId,
      type: 'WITHDRAWAL',
      amount: amountCoins,
      balanceAfter: wallet.balance,
      referenceId: request.id,
      description: `Rút ${amountCoins.toLocaleString('vi-VN')} Xu về ${bankInfo.bankName} - ${bankInfo.accountNumber}`,
      now,
    });

    // 6. Thực thi lưu trữ nguyên tử qua Repository
    const savedRequest = await this.withdrawalRepo.createAtomic(request, wallet, transaction);

    return {
      id: savedRequest.id,
      workerId: savedRequest.workerId,
      amountCoins: savedRequest.amountCoins,
      bankName: savedRequest.bankInfo.bankName,
      accountNumber: savedRequest.bankInfo.accountNumber,
      accountHolderName: savedRequest.bankInfo.accountHolderName,
      status: savedRequest.status.getValue(),
      rejectionReason: savedRequest.rejectionReason,
      payoutRefCode: savedRequest.payoutRefCode,
      paidAt: savedRequest.paidAt,
      rejectedAt: savedRequest.rejectedAt,
      createdAt: savedRequest.createdAt,
      updatedAt: savedRequest.updatedAt,
    };
  }
}

