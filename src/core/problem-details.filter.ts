import { ArgumentsHost, Catch, ExceptionFilter, HttpException, Logger } from '@nestjs/common';
import { Request, Response } from 'express';
import { STATUS_CODES } from 'http';

import { trackRequest } from './request-log';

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
        exception instanceof Error ? exception.stack : undefined,
      );
    }

    if (res.headersSent) {
      res.end();
      return;
    }

    res
      .status(status)
      .type('application/problem+json')
      .json({
        type: 'about:blank',
        title: STATUS_CODES[status],
        status,
        ...detailOf(exception, status),
        instance: req.originalUrl.split('?')[0],
        requestId,
      });
  }
}

function statusOf(exception: unknown): number {
  if (exception instanceof HttpException) return exception.getStatus();

  // Erros do Express (ex.: corpo grande demais) trazem o status no próprio objeto.
  const { status, statusCode } = (exception ?? {}) as { status?: unknown; statusCode?: unknown };
  const code = status ?? statusCode;
  return typeof code === 'number' && code >= 400 && code < 500 ? code : 500;
}

function detailOf(exception: unknown, status: number): { detail?: string; errors?: string[] } {
  if (status >= 500) return { detail: 'Erro interno' };
  if (!(exception instanceof HttpException)) return { detail: STATUS_CODES[status] };

  const body = exception.getResponse();
  const message = typeof body === 'string' ? body : (body as { message?: unknown }).message;

  if (Array.isArray(message)) return { detail: 'Dados inválidos', errors: message as string[] };
  return { detail: typeof message === 'string' ? message : exception.message };
}
