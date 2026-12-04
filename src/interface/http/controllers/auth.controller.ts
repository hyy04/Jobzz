import { FastifyReply, FastifyRequest } from 'fastify';
import { RegisterWorkerUseCase } from '../../../usecase/register-worker.usecase';
import { LoginWorkerUseCase } from '../../../usecase/login-worker.usecase';
import { LoginAdminUseCase } from '../../../usecase/login-admin.usecase';
import { GetCurrentUserUseCase } from '../../../usecase/get-current-user.usecase';
import { LogoutUserUseCase } from '../../../usecase/logout-user.usecase';
import { loginSchema, registerWorkerSchema } from '../dto/auth.dto';
import {
  buildClearSessionCookie,
  buildSessionCookie,
  extractTokenFromRequest,
} from '../utils/cookie.util';

/**
 * Controller xử lý toàn bộ nghiệp vụ Xác thực và Phiên đăng nhập (/api/v1/auth/*)
 * @ears .sdd/features/user-auth/SPEC.md#REQ-AUTH-001..014
 */
export class AuthController {
  constructor(
    private readonly registerWorkerUseCase: RegisterWorkerUseCase,
    private readonly loginWorkerUseCase: LoginWorkerUseCase,
    private readonly loginAdminUseCase: LoginAdminUseCase,
    private readonly getCurrentUserUseCase: GetCurrentUserUseCase,
    private readonly logoutUserUseCase: LogoutUserUseCase,
    private readonly cookieSecure: boolean
  ) {}

  public register = async (request: FastifyRequest, reply: FastifyReply) => {
    const body = registerWorkerSchema.parse(request.body);
    const result = await this.registerWorkerUseCase.execute({
      fullName: body.full_name,
      email: body.email ?? null,
      phone: body.phone ?? null,
      password: body.password,
    });

    reply.header(
      'Set-Cookie',
      buildSessionCookie(result.accessToken, result.expiresInSeconds, this.cookieSecure)
    );

    return reply.status(201).send({
      success: true,
      message: 'Đăng ký tài khoản thành công.',
      data: {
        user: result.user,
        access_token: result.accessToken,
      },
    });
  };

  public loginWorker = async (request: FastifyRequest, reply: FastifyReply) => {
    const body = loginSchema.parse(request.body);
    const result = await this.loginWorkerUseCase.execute({
      identifier: body.identifier,
      password: body.password,
      clientIp: request.ip || 'unknown',
    });

    reply.header(
      'Set-Cookie',
      buildSessionCookie(result.accessToken, result.expiresInSeconds, this.cookieSecure)
    );

    return reply.status(200).send({
      success: true,
      message: 'Đăng nhập thành công.',
      data: {
        user: result.user,
        access_token: result.accessToken,
      },
    });
  };

  public loginAdmin = async (request: FastifyRequest, reply: FastifyReply) => {
    const body = loginSchema.parse(request.body);
    const previousToken = extractTokenFromRequest(request);
    const result = await this.loginAdminUseCase.execute({
      identifier: body.identifier,
      password: body.password,
      clientIp: request.ip || 'unknown',
      previousToken,
    });

    reply.header(
      'Set-Cookie',
      buildSessionCookie(result.accessToken, result.expiresInSeconds, this.cookieSecure)
    );

    return reply.status(200).send({
      success: true,
      message: 'Đăng nhập Quản trị viên thành công.',
      data: {
        user: result.user,
        access_token: result.accessToken,
      },
    });
  };

  public me = async (request: FastifyRequest, reply: FastifyReply) => {
    const profile = await this.getCurrentUserUseCase.execute(request.user?.id || '');
    return reply.status(200).send({
      success: true,
      data: {
        user: profile,
      },
    });
  };

  public logout = async (request: FastifyRequest, reply: FastifyReply) => {
    const rawToken = extractTokenFromRequest(request);
    await this.logoutUserUseCase.execute(rawToken);
    reply.header('Set-Cookie', buildClearSessionCookie(this.cookieSecure));

    return reply.status(200).send({
      success: true,
      message: 'Đăng xuất thành công.',
    });
  };
}
