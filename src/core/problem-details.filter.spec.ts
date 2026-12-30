import { ArgumentsHost, BadRequestException, Logger } from '@nestjs/common';

import { ProblemDetailsFilter } from './problem-details.filter';

describe('ProblemDetailsFilter', () => {
  const req = { method: 'POST', originalUrl: '/users', headers: {} };
  const makeRes = (headersSent = false) => {
    return {
      headersSent,
      setHeader: jest.fn(),
      once: jest.fn(),
      end: jest.fn(),
      status: jest.fn().mockReturnThis(),
      type: jest.fn().mockReturnThis(),
      json: jest.fn(),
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

  it('só encerra a resposta se os headers já foram enviados', () => {
    jest.spyOn(Logger.prototype, 'error').mockImplementation();
    const res = makeRes(true);

    new ProblemDetailsFilter().catch(new Error('x'), hostFor(res));

    expect(res.end).toHaveBeenCalled();
    expect(res.json).not.toHaveBeenCalled();
  });
});
