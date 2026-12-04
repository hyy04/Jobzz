import { z } from 'zod';

/**
 * Zod Validation Schemas cho các endpoint xác thực (/api/v1/auth/*)
 * @ears .sdd/features/user-auth/SPEC.md#REQ-AUTH-001..011
 */

export const registerWorkerSchema = z
  .object({
    full_name: z
      .string({ required_error: 'Họ tên là bắt buộc.' })
      .trim()
      .min(2, 'Họ tên tối thiểu 2 ký tự.')
      .max(100, 'Họ tên tối đa 100 ký tự.'),
    email: z.string().trim().max(254, 'Email tối đa 254 ký tự.').optional().nullable(),
    phone: z.string().trim().max(20, 'Số điện thoại tối đa 20 ký tự.').optional().nullable(),
    password: z
      .string({ required_error: 'Mật khẩu là bắt buộc.' })
      .min(8, 'Mật khẩu tối thiểu 8 ký tự.')
      .max(128, 'Mật khẩu tối đa 128 ký tự.')
      .refine((v) => /[a-zA-Z]/.test(v) && /\d/.test(v), {
        message: 'Mật khẩu phải chứa ít nhất 1 chữ cái và 1 chữ số.',
      }),
  })
  .refine((data) => Boolean(data.email?.trim() || data.phone?.trim()), {
    message: 'Vui lòng cung cấp ít nhất email hoặc số điện thoại.',
    path: ['email'],
  });

export const loginSchema = z.object({
  identifier: z
    .string({ required_error: 'Vui lòng nhập email hoặc số điện thoại.' })
    .trim()
    .min(3, 'Định danh đăng nhập không hợp lệ.')
    .max(254, 'Định danh đăng nhập quá dài.'),
  password: z
    .string({ required_error: 'Vui lòng nhập mật khẩu.' })
    .min(1, 'Mật khẩu không được để trống.')
    .max(128, 'Mật khẩu tối đa 128 ký tự.'),
});

export type RegisterWorkerDto = z.infer<typeof registerWorkerSchema>;
export type LoginDto = z.infer<typeof loginSchema>;
