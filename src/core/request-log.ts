import { Logger } from '@nestjs/common';
import { randomUUID } from 'crypto';
import { Request, Response } from 'express';

const logger = new Logger('HTTP');
const tracked = new WeakMap<Request, string>();
const VALID_ID = /^[\w.-]{1,128}$/;

/** Define o X-Request-Id e registra a requisição quando ela terminar. Idempotente por `req`. */
export function trackRequest(req: Request, res: Response): string {
  const existing = tracked.get(req);
  if (existing !== undefined) return existing;

  const incoming = req.headers['x-request-id'];
  const requestId =
    typeof incoming === 'string' && VALID_ID.test(incoming) ? incoming : randomUUID();
  tracked.set(req, requestId);
  res.setHeader('X-Request-Id', requestId);

  const start = Date.now();
  res.once('close', () => {
    logger.log({
      method: req.method,
      path: req.originalUrl.split('?')[0],
      status: res.statusCode,
      aborted: !res.writableFinished,
      durationMs: Date.now() - start,
      requestId,
    });
  });

  return requestId;
}
