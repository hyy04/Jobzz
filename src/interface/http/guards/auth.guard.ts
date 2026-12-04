import { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import { TokenServicePort } from '../../../usecase/ports/token-service.port';
import { TokenRevocationPort } from '../../../usecase/ports/token-revocation.port';
import { UserRepositoryPort } from '../../../usecase/ports/user-repository.port';
import {
  AuthAccountSuspendedError,
  AuthUnauthorizedError,
} from '../../../shared/errors/auth-errors';
import { UnauthorizedCreatorError } from '../../../shared/errors/task-errors';
import { UnauthorizedWorkerError } from '../../../shared/errors/claim-errors';
import { extractTokenFromRequest } from '../utils/cookie.util';

export interface AuthGuardDependencies {
  tokenService: TokenServicePort;
  tokenRevocation: TokenRevocationPort;
  userRepository: UserRepositoryPort;
}

const serverAuthDeps = new WeakMap<FastifyInstance, AuthGuardDependencies>();

export function registerAuthGuardDependencies(
  fastify: FastifyInstance,
  deps: AuthGuardDependencies
): void {
  serverAuthDeps.set(fastify, deps);
}

async function resolvePrincipal(request: FastifyRequest): Promise<{
  id: string;
  role: 'WORKER' | 'ADMIN';
  jti: string;
} | null> {
  const deps = serverAuthDeps.get(request.server);
  if (!deps) {
    throw new AuthUnauthorizedError();
  }

  const rawToken = extractTokenFromRequest(request);
  if (!rawToken) {
    return null;
  }

  const claims = deps.tokenService.verify(rawToken);
  if (!claims) {
    return null;
  }

  if (await deps.tokenRevocation.isRevoked(claims.jti)) {
    return null;
  }

  const user = await deps.userRepository.findById(claims.sub);
  if (!user) {
    return null;
  }

  if (!user.isActive()) {
    throw new AuthAccountSuspendedError();
  }

  return {
    id: user.id,
    role: user.role.getValue(),
    jti: claims.jti,
  };
}

/**
 * Gắn ngữ cảnh user nếu có phiên hợp lệ, không chặn khách vãng lai (REQ-AUTH-018)
 * @ears .sdd/features/user-auth/SPEC.md#REQ-AUTH-018
 */
export async function optionalAuth(request: FastifyRequest, _reply: FastifyReply): Promise<void> {
  try {
    const principal = await resolvePrincipal(request);
    if (principal) {
      request.user = { id: principal.id, role: principal.role };
    }
  } catch {
    // Khách vãng lai hoặc phiên lỗi vẫn xem được nội dung công khai
    request.user = undefined;
  }
}

/**
 * Guard bắt buộc xác thực phiên thật bằng Cookie HttpOnly hoặc Bearer JWT
 * Bỏ qua hoàn toàn mọi header giả lập x-user-role / x-worker-id (REQ-AUTH-015..016)
 * @ears .sdd/features/user-auth/SPEC.md#REQ-AUTH-015
 * @ears .sdd/features/user-auth/SPEC.md#REQ-AUTH-016
 */
export async function requireAuth(request: FastifyRequest, _reply: FastifyReply): Promise<void> {
  const principal = await resolvePrincipal(request);
  if (!principal) {
    throw new AuthUnauthorizedError();
  }
  request.user = { id: principal.id, role: principal.role };
}

/**
 * Guard yêu cầu phiên thật với vai trò ADMIN (REQ-AUTH-016..017)
 * @ears .sdd/features/user-auth/SPEC.md#REQ-AUTH-017
 */
export async function requireAdminSession(
  request: FastifyRequest,
  reply: FastifyReply
): Promise<void> {
  await requireAuth(request, reply);
  if (request.user?.role !== 'ADMIN') {
    throw new UnauthorizedCreatorError();
  }
}

/**
 * Guard yêu cầu phiên thật với vai trò WORKER (REQ-AUTH-016..017)
 * @ears .sdd/features/user-auth/SPEC.md#REQ-AUTH-017
 */
export async function requireWorkerSession(
  request: FastifyRequest,
  reply: FastifyReply
): Promise<void> {
  await requireAuth(request, reply);
  if (request.user?.role !== 'WORKER') {
    throw new UnauthorizedWorkerError();
  }
}
