export interface Session {
  id: string;
  userId: string;
  /** Milissegundos desde 1970: o login. */
  createdAt: number;
  /** O login ou a última renovação. */
  lastUsedAt: number;
  userAgent: string;
  ip: string;
  /** Hash do `deviceToken` em que a sessão nasceu. */
  deviceHash: string;
}

export abstract class SessionStore {
  abstract create(session: Session, refreshHash: string, ttlSeconds: number): Promise<void>;
  abstract find(id: string): Promise<Session | null>;
  /** Atômico. Um hash diferente do atual apaga a sessão e devolve false. */
  abstract rotate(
    id: string,
    oldHash: string,
    newHash: string,
    ttlSeconds: number,
  ): Promise<boolean>;
  abstract delete(id: string): Promise<void>;
  abstract deleteByUser(userId: string): Promise<void>;
  /** As sessões vivas do usuário, da mais antiga para a mais nova. */
  abstract listByUser(userId: string): Promise<Session[]>;
}
