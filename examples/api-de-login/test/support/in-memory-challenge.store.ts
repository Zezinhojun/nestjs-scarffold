import { Challenge, ChallengeStore } from '../../src/modules/auth/domain/challenge.store.js';

type Row = { challenge: Challenge; codeHash: string; errors: number; expiresAt: number };

export class InMemoryChallengeStore implements ChallengeStore {
  private readonly rows = new Map<string, Row>();

  create(id: string, challenge: Challenge, codeHash: string, ttl: number): Promise<void> {
    this.rows.set(id, {
      challenge: { ...challenge },
      codeHash,
      errors: 0,
      expiresAt: Date.now() + ttl * 1000,
    });
    return Promise.resolve();
  }

  answer(id: string, codeHash: string): Promise<Challenge | null> {
    const row = this.rows.get(id);
    if (!row || row.expiresAt <= Date.now()) return Promise.resolve(null);
    if (row.codeHash === codeHash) {
      this.rows.delete(id);
      return Promise.resolve(row.challenge);
    }
    row.errors += 1;
    if (row.errors >= 5) this.rows.delete(id);
    return Promise.resolve(null);
  }
}
