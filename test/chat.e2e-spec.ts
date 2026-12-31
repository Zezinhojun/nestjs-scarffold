import { createServer, Server } from 'node:http';
import { AddressInfo } from 'node:net';

import { INestApplication } from '@nestjs/common';
import { WsAdapter } from '@nestjs/platform-ws';
import { Test } from '@nestjs/testing';
import { createClient } from 'redis';
import { DataSource } from 'typeorm';
import WebSocket from 'ws';

import { AppModule } from './../src/app.module.js';
import { ChatOptions } from './../src/modules/chat/application/chat.service.js';
import { IdentityProvider } from './../src/modules/chat/domain/identity.provider.js';
import { HttpIdentityProvider } from './../src/modules/chat/infrastructure/http-identity.provider.js';
import { testEnv } from './support/test-env.js';

type Frame = { event: string; data: Record<string, unknown> };

/** Faz o papel da API de login: token → usuário. */
const sessions = new Map<string, string>();
let login: Server;
let loginUrl: string;
const apps: INestApplication[] = [];
const sockets: WebSocket[] = [];

beforeAll(async () => {
  login = createServer((request, response) => {
    const id = sessions.get(request.headers.authorization?.split(' ')[1] ?? '');
    response.writeHead(id ? 200 : 401, { 'content-type': 'application/json' });
    response.end(JSON.stringify({ id }));
  });
  await new Promise<void>((resolve) => login.listen(0, resolve));
  loginUrl = `http://127.0.0.1:${(login.address() as AddressInfo).port}`;
});

afterAll(() => {
  login.closeAllConnections();
  login.close();
});

/** Uma instância da aplicação numa porta livre. */
async function start() {
  const moduleFixture = await Test.createTestingModule({ imports: [AppModule] })
    .overrideProvider(IdentityProvider)
    .useValue(new HttpIdentityProvider(loginUrl))
    .overrideProvider(ChatOptions)
    .useValue({ authTimeoutMs: 500, recheckMs: 200, heartbeatMs: 200 })
    .compile();
  const app = moduleFixture.createNestApplication();
  app.useWebSocketAdapter(new WsAdapter(app));
  await app.listen(0, '127.0.0.1');
  apps.push(app);
  const { port } = (app.getHttpServer() as Server).address() as AddressInfo;
  return { app, url: `ws://127.0.0.1:${port}/ws` };
}

async function connect(url: string) {
  const socket = new WebSocket(url);
  sockets.push(socket);
  const frames: Frame[] = [];
  socket.on('message', (raw) => frames.push(JSON.parse((raw as Buffer).toString()) as Frame));
  const closed = new Promise<number>((resolve) => socket.on('close', resolve));
  await new Promise((resolve, reject) => socket.once('open', resolve).once('error', reject));

  const send = (event: string, data: object) => socket.send(JSON.stringify({ event, data }));
  /** O próximo quadro desse tipo, que ainda não foi lido. */
  const next = (event: string) =>
    vi.waitFor(() => {
      const index = frames.findIndex((frame) => frame.event === event);
      if (index < 0) throw new Error(`sem ${event}`);
      return frames.splice(index, 1)[0].data;
    });
  return { socket, frames, closed, send, next };
}

async function enter(url: string, userId: string, nickname: string) {
  sessions.set(`token-${userId}`, userId);
  const client = await connect(url);
  client.send('auth', { token: `token-${userId}` });
  client.send('nickname', { nickname });
  client.send('join', { room: 'sala' });
  await client.next('history').then((history) => Object.assign(client, { history }));
  return client as typeof client & { history: { messages: { text: string }[] } };
}

describe('Chat (e2e)', () => {
  beforeEach(async () => {
    sessions.clear();
    const dataSource = await new DataSource({
      type: 'postgres',
      host: testEnv.POSTGRES_HOST,
      port: Number(testEnv.POSTGRES_PORT),
      username: testEnv.POSTGRES_USER,
      password: testEnv.POSTGRES_PASSWORD,
      database: testEnv.POSTGRES_DB,
    }).initialize();
    await dataSource.query('TRUNCATE profiles, messages');
    await dataSource.destroy();
    const redis = await createClient({ url: testEnv.REDIS_URL }).connect();
    await redis.flushDb();
    redis.destroy();
  });

  afterEach(async () => {
    for (const socket of sockets.splice(0)) socket.terminate();
    for (const app of apps.splice(0)) await app.close();
  });

  it('a mensagem de uma instância chega na outra, e fica no histórico', async () => {
    const [first, second] = [await start(), await start()];
    const ana = await enter(first.url, 'u1', 'ana');
    const bia = await enter(second.url, 'u2', 'bia');

    ana.send('message', { room: 'sala', text: 'oi' });

    const expected = { room: 'sala', nickname: 'ana', text: 'oi' };
    await expect(bia.next('message')).resolves.toMatchObject(expected);
    await expect(ana.next('message')).resolves.toMatchObject(expected);

    sessions.set('token-u3', 'u3');
    const caio = await enter(second.url, 'u3', 'caio');
    expect(caio.history.messages).toMatchObject([expected]);
  });

  it('sem auth a tempo, fecha com 4401', async () => {
    const client = await connect((await start()).url);

    await expect(client.closed).resolves.toBe(4401);
  });

  it('token recusado e quadro binário fecham com 4401', async () => {
    const { url } = await start();
    const wrong = await connect(url);
    wrong.send('auth', { token: 'inventado' });
    const binary = await connect(url);
    binary.socket.send(Buffer.from('x'));

    await expect(wrong.closed).resolves.toBe(4401);
    await expect(binary.closed).resolves.toBe(4401);
  });

  it('derruba quem não responde ao ping, como um cliente que sumiu', async () => {
    const socket = new WebSocket((await start()).url, { autoPong: false });
    sockets.push(socket);

    const code = await new Promise((resolve) => socket.on('close', resolve));

    expect(code).toBe(1006);
  });

  it('consulta presa no banco é abortada', async () => {
    const { app } = await start();

    await expect(app.get(DataSource).query('SELECT pg_sleep(6)')).rejects.toThrow(/timeout/i);
  }, 10_000);

  it('quadro acima de 8 KiB fecha a conexão e o servidor segue', async () => {
    const { url } = await start();
    const ana = await enter(url, 'u1', 'ana');

    ana.send('message', { room: 'sala', text: 'a'.repeat(9000) });

    await expect(ana.closed).resolves.toBe(1009);
    await expect(enter(url, 'u2', 'bia')).resolves.toBeDefined();
  });

  it('sessão encerrada na API de login derruba a conexão', async () => {
    const ana = await enter((await start()).url, 'u1', 'ana');

    sessions.delete('token-u1');

    await expect(ana.closed).resolves.toBe(4401);
  });

  it('encerrar a aplicação com cliente conectado termina e avisa com 1001', async () => {
    const { app, url } = await start();
    const ana = await enter(url, 'u1', 'ana');

    await app.close();
    apps.length = 0;

    await expect(ana.closed).resolves.toBe(1001);
  });

  it('perder a assinatura no Redis fecha com 1013', async () => {
    const ana = await enter((await start()).url, 'u1', 'ana');
    const admin = await createClient({ url: testEnv.REDIS_URL }).connect();

    await admin.sendCommand(['CLIENT', 'KILL', 'TYPE', 'pubsub']);
    admin.destroy();

    await expect(ana.closed).resolves.toBe(1013);
  });
});
