import { HttpException, HttpStatus } from '@nestjs/common';

import { AttemptCounter } from '../domain/attempt.counter.js';

export const attemptWindowSeconds = 15 * 60;

/** Conta mais uma tentativa; acima de 5 na janela, 429. */
export async function limit(attempts: AttemptCounter, key: string): Promise<void> {
  if ((await attempts.hit(key, attemptWindowSeconds)) > 5) {
    throw new HttpException('Muitas tentativas; tente mais tarde', HttpStatus.TOO_MANY_REQUESTS);
  }
}
