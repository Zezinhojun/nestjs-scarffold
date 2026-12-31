import { AttemptCounter } from '../../src/modules/auth/domain/attempt.counter.js';

export class InMemoryAttemptCounter implements AttemptCounter {
  private readonly rows = new Map<string, { total: number; expiresAt: number }>();

  hit(key: string, windowSeconds: number): Promise<number> {
    let row = this.rows.get(key);
    if (!row || row.expiresAt <= Date.now()) {
      row = { total: 0, expiresAt: Date.now() + windowSeconds * 1000 };
      this.rows.set(key, row);
    }
    row.total += 1;
    return Promise.resolve(row.total);
  }

  reset(key: string): Promise<void> {
    this.rows.delete(key);
    return Promise.resolve();
  }
}
