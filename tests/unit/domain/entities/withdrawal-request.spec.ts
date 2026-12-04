import { describe, it, expect } from 'vitest';
import { WithdrawalRequest } from '../../../../src/domain/entities/withdrawal-request.entity';
import { BankInfo } from '../../../../src/domain/value-objects/bank-info.vo';
import { WithdrawalStatus } from '../../../../src/domain/value-objects/withdrawal-status.vo';
import { WorkerWallet } from '../../../../src/domain/entities/worker-wallet.entity';
import {
  WithdrawalAlreadyProcessedError,
  InvalidRejectionReasonError,
} from '../../../../src/shared/errors/claim-errors';

describe('T001-WAW Domain: WithdrawalRequest & WorkerWallet Entities', () => {
  const sampleBankInfo = BankInfo.create({
    bankName: 'Vietcombank',
    accountNumber: '0123456789',
    accountHolderName: 'nguyen van a',
  });

  describe('BankInfo Value Object', () => {
    it('chuẩn hóa tên chủ thẻ thành chữ HOA và trim khoảng trắng', () => {
      const bank = BankInfo.create({
        bankName: '  Techcombank  ',
        accountNumber: ' 19034567890123 ',
        accountHolderName: '   tran thi b   ',
      });

      expect(bank.bankName).toBe('Techcombank');
      expect(bank.accountNumber).toBe('19034567890123');
      expect(bank.accountHolderName).toBe('TRAN THI B');
    });

    it('từ chối số tài khoản không hợp lệ (dưới 6 hoặc trên 25 ký tự hoặc chứa chữ)', () => {
      expect(() =>
        BankInfo.create({
          bankName: 'MBBank',
          accountNumber: '123',
          accountHolderName: 'LE VAN C',
        })
      ).toThrowError();

      expect(() =>
        BankInfo.create({
          bankName: 'MBBank',
          accountNumber: '123456ABC',
          accountHolderName: 'LE VAN C',
        })
      ).toThrowError();
    });
  });

  describe('WithdrawalStatus Value Object', () => {
    it('khởi tạo hợp lệ các trạng thái PENDING_PAYOUT, PAID, REJECTED', () => {
      const pending = WithdrawalStatus.create('PENDING_PAYOUT');
      expect(pending.isPendingPayout()).toBe(true);

      const paid = WithdrawalStatus.create('PAID');
      expect(paid.isPaid()).toBe(true);

      const rejected = WithdrawalStatus.create('REJECTED');
      expect(rejected.isRejected()).toBe(true);
    });

    it('từ chối trạng thái không hợp lệ', () => {
      expect(() => WithdrawalStatus.create('UNKNOWN')).toThrowError();
    });
  });

  describe('WithdrawalRequest Entity Lifecycle', () => {
    it('tạo yêu cầu rút tiền mới ở trạng thái PENDING_PAYOUT', () => {
      const req = WithdrawalRequest.create({
        workerId: 'worker-01',
        amountCoins: 25000,
        bankInfo: sampleBankInfo,
      });

      expect(req.id).toBeDefined();
      expect(req.workerId).toBe('worker-01');
      expect(req.amountCoins).toBe(25000);
      expect(req.bankInfo.bankName).toBe('Vietcombank');
      expect(req.status.isPendingPayout()).toBe(true);
      expect(req.paidAt).toBeNull();
      expect(req.rejectedAt).toBeNull();
    });

    it('Admin xác nhận chi trả chuyển khoản thành công (pay)', () => {
      const req = WithdrawalRequest.create({
        workerId: 'worker-01',
        amountCoins: 20000,
        bankInfo: sampleBankInfo,
      });

      const paidTime = new Date('2026-11-24T10:00:00Z');
      req.pay('admin-01', 'REF-VCB-123456', paidTime);

      expect(req.status.isPaid()).toBe(true);
      expect(req.processedBy).toBe('admin-01');
      expect(req.payoutRefCode).toBe('REF-VCB-123456');
      expect(req.paidAt).toEqual(paidTime);

      // Thao tác lại sẽ bị lỗi WithdrawalAlreadyProcessedError
      expect(() => req.pay('admin-02')).toThrowError(WithdrawalAlreadyProcessedError);
      expect(() => req.reject('admin-02', 'Lý do từ chối dài hơn mười ký tự')).toThrowError(
        WithdrawalAlreadyProcessedError
      );
    });

    it('Admin từ chối chi trả kèm lý do hợp lệ (reject)', () => {
      const req = WithdrawalRequest.create({
        workerId: 'worker-02',
        amountCoins: 15000,
        bankInfo: sampleBankInfo,
      });

      const rejectTime = new Date('2026-11-24T11:00:00Z');
      req.reject('admin-01', 'Số tài khoản không tồn tại tại ngân hàng Vietcombank', rejectTime);

      expect(req.status.isRejected()).toBe(true);
      expect(req.processedBy).toBe('admin-01');
      expect(req.rejectionReason).toContain('Số tài khoản không tồn tại');
      expect(req.rejectedAt).toEqual(rejectTime);

      // Thao tác lại sẽ bị lỗi WithdrawalAlreadyProcessedError
      expect(() => req.pay('admin-01')).toThrowError(WithdrawalAlreadyProcessedError);
    });

    it('từ chối nếu lý do từ chối ngắn hơn 10 ký tự', () => {
      const req = WithdrawalRequest.create({
        workerId: 'worker-03',
        amountCoins: 15000,
        bankInfo: sampleBankInfo,
      });

      expect(() => req.reject('admin-01', 'Quá ngắn')).toThrowError(
        InvalidRejectionReasonError
      );
    });
  });

  describe('WorkerWallet holdForWithdrawal & releaseRefund', () => {
    it('khấu trừ số dư ví khả dụng khi đặt lệnh rút tiền (holdForWithdrawal)', () => {
      const wallet = WorkerWallet.create({
        workerId: 'worker-01',
        balance: 50000,
      });

      wallet.holdForWithdrawal(20000);
      expect(wallet.balance).toBe(30000);
    });

    it('ném lỗi nếu rút vượt quá số dư khả dụng', () => {
      const wallet = WorkerWallet.create({
        workerId: 'worker-01',
        balance: 10000,
      });

      expect(() => wallet.holdForWithdrawal(20000)).toThrowError();
      expect(wallet.balance).toBe(10000);
    });

    it('hoàn Xu vào số dư ví khả dụng khi lệnh rút bị từ chối (releaseRefund)', () => {
      const wallet = WorkerWallet.create({
        workerId: 'worker-01',
        balance: 30000,
      });

      wallet.releaseRefund(20000);
      expect(wallet.balance).toBe(50000);
    });
  });
});

