import { TokenPurpose, TokenStore } from '../../src/modules/auth/domain/token.store.js';

export class InMemoryTokenStore implements TokenStore {
  private readonly rows = new Map<string, { userId: string; expiresAt: number }>();
  private readonly latest = new Map<string, string>();

  issue(purpose: TokenPurpose, userId: string, hash: string, ttl: number): Promise<void> {
    const owner = `${purpose}:${userId}`;
    const previous = this.latest.get(owner);
    if (previous) this.rows.delete(previous);
    this.latest.set(owner, `${purpose}:${hash}`);
    this.rows.set(`${purpose}:${hash}`, { userId, expiresAt: Date.now() + ttl * 1000 });
    return Promise.resolve();
  }

  find(purpose: TokenPurpose, hash: string): Promise<string | null> {
    const row = this.rows.get(`${purpose}:${hash}`);
    return Promise.resolve(row && row.expiresAt > Date.now() ? row.userId : null);
  }

  async consume(purpose: TokenPurpose, hash: string): Promise<string | null> {
    // Sem await entre ler e apagar.
    const found = this.find(purpose, hash);
    this.rows.delete(`${purpose}:${hash}`);
    return found;
  }
}
