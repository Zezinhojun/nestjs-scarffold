import {
  ArgumentsHost,
  BadRequestException,
  InternalServerErrorException,
  Logger,
} from '@nestjs/common';

import { ProblemDetailsFilter } from './problem-details.filter.js';

describe('ProblemDetailsFilter', () => {
  const req = { method: 'POST', originalUrl: '/users', headers: {} };
  const makeRes = (headersSent = false) => {
    return {
      headersSent,
      setHeader: vi.fn(),
      once: vi.fn(),
      end: vi.fn(),
      status: vi.fn().mockReturnThis(),
      type: vi.fn().mockReturnThis(),
      json: vi.fn(),
    };
  };
  const hostFor = (res: ReturnType<typeof makeRes>) =>
    ({
      switchToHttp: () => ({ getRequest: () => req, getResponse: () => res }),
    }) as unknown as ArgumentsHost;

  it('lista as mensagens de validação em errors', () => {
    const res = makeRes();

    new ProblemDetailsFilter().catch(
      new BadRequestException(['email deve ser um e-mail']),
      hostFor(res),
    );

    expect(res.json).toHaveBeenCalledWith(
      expect.objectContaining({
        status: 400,
        detail: 'Dados inválidos',
        errors: ['email deve ser um e-mail'],
      }),
    );
  });

  it('trata como 500 o erro de terceiros que só traz um status', () => {
    vi.spyOn(Logger.prototype, 'error').mockImplementation(() => undefined);
    const res = makeRes();

    new ProblemDetailsFilter().catch(
      Object.assign(new Error('API externa'), { status: 401 }),
      hostFor(res),
    );

    expect(res.status).toHaveBeenCalledWith(500);
  });

  it('registra o erro inesperado com o requestId', () => {
    const error = vi.spyOn(Logger.prototype, 'error').mockImplementation(() => undefined);
    const res = makeRes();

    new ProblemDetailsFilter().catch(new Error('falhou'), hostFor(res));

    const [[{ requestId }]] = res.json.mock.calls as [[{ requestId: string }]];
    expect(error).toHaveBeenCalledWith(
      expect.objectContaining({ requestId, message: 'falhou' }),
      expect.stringContaining('falhou'),
    );
  });

  it('registra a cadeia de causas do erro', () => {
    const error = vi.spyOn(Logger.prototype, 'error').mockImplementation(() => undefined);
    const cause = new Error('ECONNREFUSED');

    new ProblemDetailsFilter().catch(
      new InternalServerErrorException('falha ao salvar', { cause }),
      hostFor(makeRes()),
    );

    expect(error.mock.calls[0]?.[1]).toContain('Caused by: Error: ECONNREFUSED');
  });

  it('não entra em laço com causa circular', () => {
    const error = vi.spyOn(Logger.prototype, 'error').mockImplementation(() => undefined);
    const first = new Error('primeiro');
    first.cause = new Error('segundo', { cause: first });

    new ProblemDetailsFilter().catch(first, hostFor(makeRes()));

    expect(String(error.mock.calls[0]?.[1]).match(/Caused by:/g)).toHaveLength(1);
  });

  it('só encerra a resposta se os headers já foram enviados', () => {
    vi.spyOn(Logger.prototype, 'error').mockImplementation(() => undefined);
    const res = makeRes(true);

    new ProblemDetailsFilter().catch(new Error('x'), hostFor(res));

    expect(res.end).toHaveBeenCalled();
    expect(res.json).not.toHaveBeenCalled();
  });
});
