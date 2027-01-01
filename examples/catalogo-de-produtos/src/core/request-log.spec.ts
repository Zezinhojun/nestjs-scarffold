import { Logger } from '@nestjs/common';
import { EventEmitter } from 'events';
import { Request, Response } from 'express';
import type { MockInstance } from 'vitest';

import { trackRequest } from './request-log.js';

const makeReq = (id?: string) =>
  ({
    method: 'GET',
    originalUrl: '/users?token=x',
    headers: id === undefined ? {} : { 'x-request-id': id },
  }) as unknown as Request;

const makeRes = () => {
  const res = Object.assign(new EventEmitter(), { statusCode: 201, setHeader: vi.fn() });
  return res as unknown as typeof res & Omit<Response, keyof typeof res>;
};

describe('trackRequest', () => {
  let log: MockInstance;

  beforeEach(() => {
    log = vi.spyOn(Logger.prototype, 'log').mockImplementation(() => undefined);
  });

  afterEach(() => log.mockRestore());

  it('reaproveita um X-Request-Id válido', () => {
    const res = makeRes();

    expect(trackRequest(makeReq('abc-123'), res)).toBe('abc-123');
    expect(res.setHeader).toHaveBeenCalledWith('X-Request-Id', 'abc-123');
  });

  it.each(['a'.repeat(129), 'com espaço'])('troca o ID inválido "%s" por UUID', (id) => {
    expect(trackRequest(makeReq(id), makeRes())).toMatch(/^[0-9a-f-]{36}$/);
  });

  it('registra uma vez só, sem query string', () => {
    const req = makeReq('abc');
    const res = makeRes();

    expect(trackRequest(req, res)).toBe(trackRequest(req, res));
    res.emit('close');

    expect(log).toHaveBeenCalledTimes(1);
    expect(log).toHaveBeenCalledWith(
      expect.objectContaining({ method: 'GET', path: '/users', status: 201, requestId: 'abc' }),
    );
  });

  it.each([
    [false, true],
    [true, false],
  ])('com a resposta enviada = %s, marca aborted = %s', (writableFinished, aborted) => {
    const res = Object.assign(makeRes(), { writableFinished });

    trackRequest(makeReq(), res);
    res.emit('close');

    expect(log).toHaveBeenCalledWith(expect.objectContaining({ aborted }));
  });

  it('só registra quando a conexão fecha, mesmo sem "finish"', () => {
    const res = makeRes();

    trackRequest(makeReq(), res);
    expect(log).not.toHaveBeenCalled();
    res.emit('close');

    expect(log).toHaveBeenCalledTimes(1);
  });
});
