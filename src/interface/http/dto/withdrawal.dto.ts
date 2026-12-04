import { z } from 'zod';

export const createWithdrawalSchema = z.object({
  amount_coins: z
    .number({ required_error: 'Số Xu rút là bắt buộc.' })
    .int('Số Xu rút phải là số nguyên dương.')
    .min(10000, 'Hạn mức rút tiền tối thiểu là 10.000 Xu.'),
  bank_name: z
    .string({ required_error: 'Tên ngân hàng là bắt buộc.' })
    .min(2, 'Tên ngân hàng tối thiểu 2 ký tự.')
    .max(100, 'Tên ngân hàng tối đa 100 ký tự.'),
  account_number: z
    .string({ required_error: 'Số tài khoản ngân hàng là bắt buộc.' })
    .regex(/^\d{6,25}$/, 'Số tài khoản ngân hàng chỉ chứa số, độ dài từ 6 đến 25 chữ số.'),
  account_holder_name: z
    .string({ required_error: 'Tên chủ tài khoản là bắt buộc.' })
    .min(2, 'Tên chủ tài khoản tối thiểu 2 ký tự.')
    .max(150, 'Tên chủ tài khoản tối đa 150 ký tự.'),
});

export type CreateWithdrawalDto = z.infer<typeof createWithdrawalSchema>;

export const processPayoutSchema = z.object({
  payout_ref_code: z.string().max(100, 'Mã tham chiếu tối đa 100 ký tự.').optional().nullable(),
});

export type ProcessPayoutDto = z.infer<typeof processPayoutSchema>;

export const rejectPayoutSchema = z.object({
  rejection_reason: z
    .string({ required_error: 'Lý do từ chối là bắt buộc.' })
    .min(10, 'Lý do từ chối chi trả tối thiểu 10 ký tự.')
    .max(500, 'Lý do từ chối chi trả tối đa 500 ký tự.'),
});

export type RejectPayoutDto = z.infer<typeof rejectPayoutSchema>;

export const listWithdrawalsQuerySchema = z.object({
  status: z
    .enum(['PENDING_PAYOUT', 'PAID', 'REJECTED'])
    .optional()
    .or(z.literal(''))
    .transform((val) => (val === '' ? undefined : val)),
  worker_id: z.string().optional(),
  page: z.coerce.number().int().min(1).optional().default(1),
  limit: z.coerce.number().int().min(1).max(100).optional().default(10),
});

export type ListWithdrawalsQueryDto = z.infer<typeof listWithdrawalsQuerySchema>;

