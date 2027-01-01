import { Logger } from '@nestjs/common';

import {
  InMemoryBroadcast,
  InMemoryMessageRepository,
  InMemoryProfileRepository,
  InMemorySendCounter,
} from '../../../../test/support/in-memory-chat.js';
import { IdentityProvider } from '../domain/identity.provider.js';
import { ChatClient, ChatService, Connection } from './chat.service.js';

class FakeIdentity implements IdentityProvider {
  readonly tokens = new Map([
    ['t1', 'u1'],
    ['t1b', 'u1'],
    ['t2', 'u2'],
  ]);
  down = false;
  calls = 0;

  userId(token: string): Promise<string | null> {
    this.calls++;
    if (this.down) return Promise.reject(new Error('fora'));
    return Promise.resolve(this.tokens.get(token) ?? null);
  }
}

class FakeClient implements ChatClient {
  readonly events: [string, unknown][] = [];
  closed: number | undefined;

  send(event: string, data: unknown): void {
    this.events.push([event, data]);
  }

  close(code: number): void {
    this.closed = code;
  }

  of(event: string): unknown[] {
    return this.events.filter(([name]) => name === event).map(([, data]) => data);
  }

  errors(): string[] {
    return this.of('error').map((data) => (data as { code: string }).code);
  }
}

describe('ChatService', () => {
  let identity: FakeIdentity;
  let broadcast: InMemoryBroadcast;
  let messages: InMemoryMessageRepository;
  let chat: ChatService;

  const build = (channel: InMemoryBroadcast) =>
    new ChatService(identity, new InMemoryProfileRepository(), messages, channel, counter, {
      authTimeoutMs: 5000,
      recheckMs: 60_000,
      heartbeatMs: 30_000,
    });
  let counter: InMemorySendCounter;

  beforeEach(() => {
    vi.useFakeTimers();
    identity = new FakeIdentity();
    broadcast = new InMemoryBroadcast();
    messages = new InMemoryMessageRepository();
    counter = new InMemorySendCounter();
    chat = build(broadcast);
  });

  afterEach(() => {
    chat.closeAll(1001);
    vi.useRealTimers();
  });

  const open = () => {
    const client = new FakeClient();
    return { client, connection: chat.connect(client) };
  };
  const send = (connection: Connection, event: string, data: object) =>
    chat.handle(connection, JSON.stringify({ event, data }));
  const enter = async (token = 't1', nickname = 'ana', room = 'sala') => {
    const user = open();
    await send(user.connection, 'auth', { token });
    await send(user.connection, 'nickname', { nickname });
    await send(user.connection, 'join', { room });
    return user;
  };
  const say = (connection: Connection, text: string, room = 'sala') =>
    send(connection, 'message', { room, text });

  it('autentica, pede o apelido e entra na sala', async () => {
    const { client, connection } = open();
    await send(connection, 'auth', { token: 't1' });
    await send(connection, 'join', { room: 'sala' });
    await send(connection, 'nickname', { nickname: 'ana' });
    await send(connection, 'join', { room: 'sala' });

    expect(client.of('ready')).toEqual([{ nickname: null }, { nickname: 'ana' }]);
    expect(client.errors()).toEqual(['nickname_required']);
    expect(client.of('history')).toEqual([{ room: 'sala', messages: [] }]);
    expect(client.closed).toBeUndefined();
  });

  it('processa em ordem o que chega sem esperar', async () => {
    const { client, connection } = open();

    void send(connection, 'auth', { token: 't1' });
    void send(connection, 'nickname', { nickname: 'ana' });
    await send(connection, 'join', { room: 'sala' });

    expect(client.closed).toBeUndefined();
    expect(client.of('history')).toHaveLength(1);
  });

  it('entrega a mensagem a quem está na sala, sem o id do usuário', async () => {
    const ana = await enter();
    const bia = await enter('t2', 'bia');
    const fora = await enter('t1b', 'x', 'outra');

    await say(ana.connection, '  oi  ');

    const expected = {
      id: 1,
      room: 'sala',
      nickname: 'ana',
      text: 'oi',
      sentAt: new Date().toISOString(),
    };
    expect(ana.client.of('message')).toEqual([expected]);
    expect(bia.client.of('message')).toEqual([expected]);
    expect(fora.client.of('message')).toEqual([]);
  });

  it('dá as últimas 50 a quem entra', async () => {
    for (let i = 0; i < 55; i++) {
      const message = { room: 'sala', userId: 'u9', nickname: 'z', sentAt: new Date() };
      await messages.add({ ...message, text: String(i) });
    }

    const { client } = await enter();

    const [history] = client.of('history') as { messages: { text: string }[] }[];
    expect(history.messages.map((m) => m.text)).toEqual(
      Array.from({ length: 50 }, (_, i) => String(i + 5)),
    );
  });

  it('não perde nem repete o que chega enquanto o histórico é lido', async () => {
    const ana = await enter();
    await say(ana.connection, 'antes');
    const last: InMemoryMessageRepository['last'] = messages.last.bind(messages);
    vi.spyOn(messages, 'last').mockImplementationOnce(async (room: string, count: number) => {
      await say(ana.connection, 'durante');
      const found = await last(room, count);
      await say(ana.connection, 'depois da leitura');
      return found;
    });

    const bia = await enter('t2', 'bia');

    const texts = (list: unknown[]) => (list as { text: string }[]).map((m) => m.text);
    const [history] = bia.client.of('history') as { messages: unknown[] }[];
    expect(texts(history.messages)).toEqual(['antes', 'durante']);
    expect(texts(bia.client.of('message'))).toEqual(['depois da leitura']);
    expect(bia.client.events.map(([name]) => name).slice(-2)).toEqual(['history', 'message']);
  });

  it('sai da sala e para de receber', async () => {
    const ana = await enter();
    const bia = await enter('t2', 'bia');

    await send(bia.connection, 'leave', { room: 'sala' });
    await say(ana.connection, 'oi');
    await say(bia.connection, 'oi');

    expect(bia.client.of('left')).toEqual([{ room: 'sala' }]);
    expect(bia.client.of('message')).toEqual([]);
    expect(bia.client.errors()).toEqual(['not_in_room']);
  });

  it('não troca de apelido nem repete o de outro', async () => {
    const ana = await enter();
    const { client, connection } = open();
    await send(connection, 'auth', { token: 't2' });

    await send(connection, 'nickname', { nickname: 'ana' });
    await send(ana.connection, 'nickname', { nickname: 'outra' });

    expect(client.errors()).toEqual(['nickname_taken']);
    expect(ana.client.errors()).toEqual(['nickname_fixed']);
  });

  it.each([
    ['nickname', { nickname: 'An' }],
    ['nickname', { nickname: 'Ana' }],
    ['nickname', { nickname: 'a'.repeat(21) }],
    ['join', { room: 'com espaço' }],
    ['join', { room: 'a'.repeat(31) }],
    ['message', { room: 'sala', text: '   ' }],
    ['message', { room: 'sala', text: 'a'.repeat(1001) }],
    ['message', { room: 'sala', text: 5 }],
    ['outro', {}],
  ])('recusa %s %o', async (event, data) => {
    const user = event === 'nickname' ? open() : await enter();
    if (event === 'nickname') await send(user.connection, 'auth', { token: 't1' });

    await send(user.connection, event, data);

    expect(user.client.errors()).toEqual(['invalid']);
  });

  it.each(['não é json', '5', 'null', '{"event":5}', '{"event":"join"}', '[]'])(
    'responde erro ao quadro %s',
    async (raw) => {
      const ana = await enter();

      await chat.handle(ana.connection, raw);

      expect(ana.client.errors()).toEqual(['invalid']);
    },
  );

  it.each([
    ['{"event":"join","data":{"room":"a"}}'],
    ['lixo'],
    ['{"event":"auth","data":{"token":"ruim"}}'],
    ['{"event":"auth","data":{}}'],
  ])('sem autenticação válida, fecha: %s', async (raw) => {
    const { client, connection } = open();

    await chat.handle(connection, raw);

    expect(client.closed).toBe(4401);
  });

  it('fecha quem não se autentica em 5 segundos', async () => {
    const { client } = open();

    await vi.advanceTimersByTimeAsync(5000);

    expect(client.closed).toBe(4401);
  });

  it('limita uma sala por conexão a 10', async () => {
    const ana = await enter();
    for (let i = 0; i < 10; i++) await send(ana.connection, 'join', { room: `s${i}` });

    expect(ana.client.errors()).toEqual(['too_many_rooms']);
  });

  it('limita a 10 mensagens em 10 segundos, somando as conexões', async () => {
    const first = await enter();
    const second = await enter('t1b');
    for (let i = 0; i < 10; i++) await say(first.connection, 'oi');

    await say(second.connection, 'oi');
    expect(second.client.errors()).toContain('rate_limited');

    await vi.advanceTimersByTimeAsync(10_000);
    await say(second.connection, 'oi');
    expect(second.client.of('message')).toHaveLength(11);
  });

  it('fecha a conexão no 31º evento em 10 segundos, sem processá-lo', async () => {
    const { client, connection } = open();
    for (let i = 0; i < 30; i++) await send(connection, 'auth', { token: 't1' });

    await send(connection, 'auth', { token: 't1' });

    expect(client.closed).toBe(1008);
    expect(identity.calls).toBe(30);
  });

  it('aceita no máximo 5 conexões por usuário, e libera ao sair', async () => {
    const users: ReturnType<typeof open>[] = [];
    for (let i = 0; i < 5; i++) users.push(await enter());

    const sixth = await enter();
    expect(sixth.client.closed).toBe(4429);

    chat.disconnect(users[0].connection);
    const again = await enter();
    expect(again.client.closed).toBeUndefined();
  });

  it('confere o token a cada minuto e fecha quando ele deixa de valer', async () => {
    const ana = await enter();
    await vi.advanceTimersByTimeAsync(60_000);
    expect(ana.client.closed).toBeUndefined();

    identity.tokens.delete('t1');
    await vi.advanceTimersByTimeAsync(60_000);

    expect(ana.client.closed).toBe(4401);
  });

  it('aceita o token novo do mesmo usuário e passa a conferir ele', async () => {
    const ana = await enter();
    await send(ana.connection, 'auth', { token: 't1b' });
    identity.tokens.delete('t1');

    await vi.advanceTimersByTimeAsync(60_000);

    expect(ana.client.closed).toBeUndefined();
  });

  it('fecha se o token novo for de outro usuário', async () => {
    const ana = await enter();

    await send(ana.connection, 'auth', { token: 't2' });

    expect(ana.client.closed).toBe(4401);
  });

  it('com a API de login fora, fecha com 1013', async () => {
    const ana = await enter();
    identity.down = true;
    const { client, connection } = open();

    await send(connection, 'auth', { token: 't2' });
    await vi.advanceTimersByTimeAsync(60_000);

    expect(client.closed).toBe(1013);
    expect(ana.client.closed).toBe(1013);
  });

  it('ao perder o repasse, fecha todos e não aceita novos', async () => {
    const ana = await enter();

    broadcast.lose();

    expect(ana.client.closed).toBe(1013);
    expect(open().client.closed).toBe(1013);
  });

  it('registra no log o motivo da falha, sem o quadro nem o token', async () => {
    const warn = vi.spyOn(Logger.prototype, 'warn').mockImplementation(() => undefined);
    const ana = await enter();
    vi.spyOn(messages, 'add').mockRejectedValueOnce(new Error('tabela ausente'));

    await say(ana.connection, 'segredo');
    identity.down = true;
    await vi.advanceTimersByTimeAsync(60_000);

    const logged = JSON.stringify(warn.mock.calls);
    expect(logged).toContain('tabela ausente');
    expect(logged).toContain('fora');
    expect(logged).not.toContain('segredo');
    expect(logged).not.toContain('t1');
    warn.mockRestore();
  });

  it('entrar de novo com o histórico falhando não tira da sala', async () => {
    const ana = await enter();
    vi.spyOn(messages, 'last').mockRejectedValueOnce(new Error('banco'));

    await send(ana.connection, 'join', { room: 'sala' });
    await say(ana.connection, 'oi');

    expect(ana.client.errors()).toEqual(['unavailable']);
    expect(ana.client.of('message')).toHaveLength(1);
  });

  it('API de login lenta não vira token recusado pelo prazo do auth', async () => {
    const { client, connection } = open();
    vi.spyOn(identity, 'userId').mockImplementationOnce(
      () => new Promise((resolve) => setTimeout(() => resolve('u1'), 3000)),
    );
    await vi.advanceTimersByTimeAsync(4000);

    void send(connection, 'auth', { token: 't1' });
    await vi.advanceTimersByTimeAsync(3000);

    expect(client.closed).toBeUndefined();
    expect(client.of('ready')).toHaveLength(1);
  });

  it('responde unavailable quando o banco falha', async () => {
    const ana = await enter();
    vi.spyOn(messages, 'add').mockRejectedValueOnce(new Error('banco'));

    await say(ana.connection, 'oi');

    expect(ana.client.errors()).toEqual(['unavailable']);
    expect(ana.client.of('message')).toEqual([]);
    expect(ana.client.closed).toBeUndefined();
  });
});
