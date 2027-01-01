import { createServer, Server } from 'node:http';
import { AddressInfo } from 'node:net';

import { HttpIdentityProvider } from './http-identity.provider.js';

describe('HttpIdentityProvider', () => {
  let server: Server;
  let identity: HttpIdentityProvider;
  const seen: (string | undefined)[] = [];

  beforeAll(async () => {
    server = createServer((request, response) => {
      const token = request.headers.authorization?.split(' ')[1];
      seen.push(request.url);
      if (token === 'lento') return;
      const status = token === 'bom' ? 200 : token === 'fora' ? 503 : 401;
      response.writeHead(status, { 'content-type': 'application/json' });
      response.end(JSON.stringify({ id: 'u1', email: 'a@b.com' }));
    });
    await new Promise<void>((resolve) => server.listen(0, resolve));
    const { port } = server.address() as AddressInfo;
    identity = new HttpIdentityProvider(`http://127.0.0.1:${port}/`, 200);
  });

  afterAll(() => {
    server.closeAllConnections();
    server.close();
  });

  it('devolve o id para um token aceito e null para um recusado', async () => {
    await expect(identity.userId('bom')).resolves.toBe('u1');
    await expect(identity.userId('ruim')).resolves.toBeNull();
    expect(seen).toContain('/me');
  });

  it.each(['fora', 'lento'])('lança quando não dá para saber (%s)', async (token) => {
    await expect(identity.userId(token)).rejects.toThrow();
  });

  it.each(['a\nb', 'a b', '', 'é'])('recusa o token %j sem chamar a API', async (token) => {
    const before = seen.length;

    await expect(identity.userId(token)).resolves.toBeNull();
    expect(seen).toHaveLength(before);
  });
});
