import { ArgumentsHost, Catch, ExceptionFilter, HttpException, Logger } from '@nestjs/common';
import { Request, Response } from 'express';
import { STATUS_CODES } from 'http';

import { trackRequest } from './request-log.js';

/** Responde todo erro como Problem Details (RFC 9457). */
@Catch()
export class ProblemDetailsFilter implements ExceptionFilter {
  private readonly logger = new Logger(ProblemDetailsFilter.name);

  catch(exception: unknown, host: ArgumentsHost): void {
    const req = host.switchToHttp().getRequest<Request>();
    const res = host.switchToHttp().getResponse<Response>();
    // Erros do parser de corpo acontecem antes do middleware de log.
    const requestId = trackRequest(req, res);
    const status = statusOf(exception);

    if (status >= 500) {
      this.logger.error(
        { requestId, message: exception instanceof Error ? exception.message : String(exception) },
        stackOf(exception),
      );
    }

    if (res.headersSent) {
      res.end();
      return;
    }

    const path = req.originalUrl.split('?')[0];
    const { detail, errors, challengeId } = detailOf(exception, status);

    res
      .status(status)
      .type('application/problem+json')
      .json({
        type: 'about:blank',
        title: STATUS_CODES[status],
        status,
        // O 404 do Nest cita a URL inteira; a query pode levar um token.
        detail: detail?.replace(req.originalUrl, () => path),
        errors,
        challengeId,
        instance: path,
        requestId,
      });
  }
}

// Só o stack: outras propriedades do erro podem carregar dados da requisição.
function stackOf(exception: unknown): string | undefined {
  const seen = new Set<Error>();
  for (let e = exception; e instanceof Error && !seen.has(e); e = e.cause) seen.add(e);
  return [...seen].map((e) => e.stack).join('\nCaused by: ') || undefined;
}

function statusOf(exception: unknown): number {
  if (exception instanceof HttpException) return exception.getStatus();

  // Erros do Express (ex.: corpo grande demais) trazem o status no próprio objeto.
  // `expose` separa esses de erros de terceiros (ex.: Axios), que também têm `status`.
  const { status, expose } = (exception ?? {}) as { status?: unknown; expose?: unknown };
  return expose === true && typeof status === 'number' && status >= 400 && status < 500
    ? status
    : 500;
}

function detailOf(
  exception: unknown,
  status: number,
): { detail?: string; errors?: string[]; challengeId?: string } {
  if (status >= 500) return { detail: 'Erro interno' };
  if (!(exception instanceof HttpException)) return { detail: STATUS_CODES[status] };

  // A mensagem do parser de JSON cita o corpo, que pode ter senha.
  if (exception.cause instanceof SyntaxError) return { detail: 'JSON inválido' };

  const body = exception.getResponse();
  // `challengeId`: membro extra do Problem Details, para o cliente continuar o login.
  const { message, challengeId } =
    typeof body === 'string'
      ? { message: body, challengeId: undefined }
      : (body as { message?: unknown; challengeId?: string });

  if (Array.isArray(message)) return { detail: 'Dados inválidos', errors: message as string[] };
  return { detail: typeof message === 'string' ? message : exception.message, challengeId };
}
