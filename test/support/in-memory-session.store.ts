import { Session, SessionStore } from '../../src/modules/auth/domain/session.store.js';

type Row = { session: Session; hash: string; expiresAt: number };

export class InMemorySessionStore implements SessionStore {
  readonly rows = new Map<string, Row>();

  create(session: Session, hash: string, ttl: number): Promise<void> {
    this.rows.set(session.id, {
      session: { ...session },
      hash,
      expiresAt: Date.now() + ttl * 1000,
    });
    return Promise.resolve();
  }

  find(id: string): Promise<Session | null> {
    const row = this.live(id);
    return Promise.resolve(row ? { ...row.session } : null);
  }

  rotate(id: string, oldHash: string, newHash: string, ttl: number): Promise<boolean> {
    const row = this.live(id);
    if (row?.hash !== oldHash) {
      this.rows.delete(id);
      return Promise.resolve(false);
    }
    this.rows.set(id, { session: row.session, hash: newHash, expiresAt: Date.now() + ttl * 1000 });
    return Promise.resolve(true);
  }

  delete(id: string): Promise<void> {
    this.rows.delete(id);
    return Promise.resolve();
  }

  deleteByUser(userId: string): Promise<void> {
    for (const [id, row] of this.rows) if (row.session.userId === userId) this.rows.delete(id);
    return Promise.resolve();
  }

  private live(id: string): Row | undefined {
    const row = this.rows.get(id);
    return row && row.expiresAt > Date.now() ? row : undefined;
  }
}
