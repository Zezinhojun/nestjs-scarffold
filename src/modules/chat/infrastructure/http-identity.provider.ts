import { IdentityProvider } from '../domain/identity.provider.js';

/** Pergunta à API de login, que também sabe se a sessão foi encerrada. */
export class HttpIdentityProvider implements IdentityProvider {
  private readonly url: string;

  constructor(
    baseUrl: string,
    private readonly timeoutMs = 3000,
  ) {
    this.url = `${baseUrl.replace(/\/+$/, '')}/me`;
  }

  async userId(token: string): Promise<string | null> {
    // O token vai num cabeçalho: só os caracteres de um JWT.
    if (!/^[\w.-]+$/.test(token)) return null;

    const response = await fetch(this.url, {
      headers: { authorization: `Bearer ${token}` },
      signal: AbortSignal.timeout(this.timeoutMs),
      // Um redirecionamento levaria o token a outro endereço.
      redirect: 'error',
    });
    if (response.ok) {
      const { id } = (await response.json()) as { id?: unknown };
      if (typeof id !== 'string') throw new Error('GET /me sem id');
      return id;
    }

    await response.body?.cancel();
    if (response.status === 401 || response.status === 403) return null;
    throw new Error(`GET /me respondeu ${response.status}`);
  }
}
