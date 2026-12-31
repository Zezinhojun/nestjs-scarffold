import { AddressInfo, connect, createServer, Server, Socket } from 'node:net';

import { ConfigModule } from '@nestjs/config';
import { getConnectionToken } from '@nestjs/mongoose';
import { Test } from '@nestjs/testing';
import { Connection } from 'mongoose';

import { validateEnv } from './../src/core/config/env.js';
import { DatabaseModule } from './../src/core/database/database.module.js';

describe('DatabaseModule com o banco travado', () => {
  const sockets = new Set<Socket>();
  let frozen = false;
  let proxy: Server;

  beforeAll(async () => {
    // Repassa para o MongoDB de teste até `frozen`: depois, a porta aceita e não responde.
    proxy = createServer((client) => {
      const server = connect(27018, '127.0.0.1');
      sockets.add(client).add(server);
      client.on('data', (data) => !frozen && server.write(data));
      server.on('data', (data) => !frozen && client.write(data));
      for (const socket of [client, server]) socket.on('error', () => undefined);
    });
    await new Promise<void>((resolve) => proxy.listen(0, '127.0.0.1', resolve));
  });

  afterAll(() => {
    for (const socket of sockets) socket.destroy();
    proxy.close();
    vi.unstubAllEnvs();
  });

  it('desiste em menos de 10 segundos', async () => {
    const { port } = proxy.address() as AddressInfo;
    vi.stubEnv('MONGODB_URI', `mongodb://127.0.0.1:${port}/travado?directConnection=true`);
    const moduleFixture = await Test.createTestingModule({
      imports: [ConfigModule.forRoot({ isGlobal: true, validate: validateEnv }), DatabaseModule],
    }).compile();
    const connection = moduleFixture.get<Connection>(getConnectionToken());
    await connection.db!.command({ ping: 1 });

    frozen = true;
    const started = Date.now();
    await expect(connection.db!.command({ ping: 1 })).rejects.toThrow();

    expect(Date.now() - started).toBeLessThan(10_000);
    for (const socket of sockets) socket.destroy();
    await moduleFixture.close();
  }, 90_000);
});
