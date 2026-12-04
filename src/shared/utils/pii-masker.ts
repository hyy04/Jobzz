/**
 * Tiện ích che dấu thông tin cá nhân nhạy cảm (PII Masking) cho log & error reporting
 * Tuân thủ CONSTITUTION.md SEC-01 và .sdd/constraints/business.md §2
 * @ears .sdd/features/user-auth/SPEC.md#NFR-SEC-03
 */

export function maskEmail(email: string | null | undefined): string {
  if (!email) return '[EMPTY]';
  const parts = email.split('@');
  if (parts.length !== 2) return '***';
  const [local, domain] = parts;
  const prefix = local.slice(0, Math.min(3, local.length));
  return `${prefix}***@${domain}`;
}

export function maskPhone(phone: string | null | undefined): string {
  if (!phone) return '[EMPTY]';
  const digits = phone.replace(/\s+/g, '');
  if (digits.length <= 4) return '***';
  return `***-***-${digits.slice(-4)}`;
}

export function maskIdentifier(identifier: string | null | undefined): string {
  if (!identifier) return '[EMPTY]';
  return identifier.includes('@') ? maskEmail(identifier) : maskPhone(identifier);
}

export function sanitizeAuthPayloadForLog(payload: Record<string, unknown>): Record<string, unknown> {
  const sanitized: Record<string, unknown> = {};
  for (const [key, val] of Object.entries(payload)) {
    const lower = key.toLowerCase();
    if (lower.includes('password') || lower.includes('secret')) {
      sanitized[key] = '[REDACTED]';
    } else if (lower.includes('token') || lower.includes('cookie') || lower.includes('authorization')) {
      sanitized[key] = '[TOKEN]';
    } else if (lower === 'email' && typeof val === 'string') {
      sanitized[key] = maskEmail(val);
    } else if (lower === 'phone' && typeof val === 'string') {
      sanitized[key] = maskPhone(val);
    } else if (lower === 'identifier' && typeof val === 'string') {
      sanitized[key] = maskIdentifier(val);
    } else {
      sanitized[key] = val;
    }
  }
  return sanitized;
}
