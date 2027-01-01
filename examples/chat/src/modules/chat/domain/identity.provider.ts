export abstract class IdentityProvider {
  /** O id do usuário, ou null se o token não vale. Lança se não der para saber. */
  abstract userId(token: string): Promise<string | null>;
}
