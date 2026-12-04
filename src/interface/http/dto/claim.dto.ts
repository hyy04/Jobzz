import { z } from 'zod';

export const ClaimParamSchema = z.object({
  id: z.string().min(1, 'taskId không được để trống'),
});

export const ListWorkerClaimsQuerySchema = z.object({
  status: z
    .enum([
      'ALL',
      'IN_PROGRESS',
      'SUBMITTED',
      'APPROVED',
      'REJECTED',
      'CANCELED',
      'EXPIRED',
      'CANCELED_OR_EXPIRED',
    ])
    .optional()
    .or(z.literal(''))
    .transform((v) => (v === '' ? undefined : v)),
});

export type ClaimParam = z.infer<typeof ClaimParamSchema>;
export type ListWorkerClaimsQuery = z.infer<typeof ListWorkerClaimsQuerySchema>;
