export type TokenPurpose = 'confirm' | 'reset';

/** Tokens de uso único enviados por e-mail. Só o hash é guardado. */
export abstract class TokenStore {
  /** Apaga o token anterior do mesmo usuário e propósito. */
  abstract issue(
    purpose: TokenPurpose,
    userId: string,
    hash: string,
    ttlSeconds: number,
  ): Promise<void>;
  abstract find(purpose: TokenPurpose, hash: string): Promise<string | null>;
  /** Atômico: devolve o usuário a um só chamador. */
  abstract consume(purpose: TokenPurpose, hash: string): Promise<string | null>;
}
