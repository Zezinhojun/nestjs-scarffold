import { Logger } from '@nestjs/common';
import { createClient } from 'redis';
import { DataSource } from 'typeorm';

import { validateEnv } from './../src/core/config/env.js';
import { databaseOptions } from './../src/core/database/database.options.js';
import { RedisConnection } from './../src/modules/chat/infrastructure/redis/redis.connection.js';
import { RedisBroadcast } from './../src/modules/chat/infrastructure/redis/redis-broadcast.js';
import { RedisSendCounter } from './../src/modules/chat/infrastructure/redis/redis-send.counter.js';
import { MessageModel } from './../src/modules/chat/infrastructure/typeorm/message.model.js';
import { ProfileModel } from './../src/modules/chat/infrastructure/typeorm/profile.model.js';
import { TypeOrmMessageRepository } from './../src/modules/chat/infrastructure/typeorm/typeorm-message.repository.js';
import { TypeOrmProfileRepository } from './../src/modules/chat/infrastructure/typeorm/typeorm-profile.repository.js';
import {
  broadcastContract,
  counterContract,
  messageContract,
  profileContract,
  sleep,
} from './support/chat-contracts.js';
import {
  InMemoryBroadcast,
  InMemoryMessageRepository,
  InMemoryProfileRepository,
  InMemorySendCounter,
} from './support/in-memory-chat.js';
import { testEnv } from './support/test-env.js';

const closers: (() => unknown)[] = [];

afterEach(async () => {
  for (const close of closers.splice(0)) await close();
});

const database = async () => {
  const dataSource = await new DataSource({
    ...databaseOptions(validateEnv(testEnv)),
    entities: [ProfileModel, MessageModel],
  }).initialize();
  closers.push(() => dataSource.destroy());
  await dataSource.query('TRUNCATE profiles, messages');
  return dataSource;
};

const redis = async () => {
  const connection = await RedisConnection.open(testEnv.REDIS_URL);
  closers.push(() => connection.onModuleDestroy());
  return connection;
};

const broadcast = async () => {
  const instance = await RedisBroadcast.open(testEnv.REDIS_URL, await redis());
  closers.push(() => instance.onModuleDestroy());
  return instance;
};

profileContract('em memória', () => Promise.resolve(new InMemoryProfileRepository()));
profileContract('PostgreSQL', async () => {
  const dataSource = await database();
  return new TypeOrmProfileRepository(dataSource.getRepository(ProfileModel));
});
messageContract('em memória', () => Promise.resolve(new InMemoryMessageRepository()));
messageContract('PostgreSQL', async () => {
  const dataSource = await database();
  return new TypeOrmMessageRepository(dataSource.getRepository(MessageModel));
});
counterContract('em memória', () => Promise.resolve(new InMemorySendCounter()));
counterContract('Redis', async () => {
  const connection = await redis();
  await connection.run((client) => client.flushDb());
  return new RedisSendCounter(connection);
});
broadcastContract('em memória', () => {
  const channel = new InMemoryBroadcast();
  return Promise.resolve([channel, channel.peer()]);
});
broadcastContract('Redis', async () => [await broadcast(), await broadcast()]);

describe('perda da assinatura no Redis', () => {
  it('avisa e volta a ficar pronto', async () => {
    const instance = await broadcast();
    let lost = 0;
    instance.subscribe(
      () => undefined,
      () => lost++,
    );
    const admin = await createClient({ url: testEnv.REDIS_URL }).connect();
    closers.push(() => admin.destroy());

    await admin.sendCommand(['CLIENT', 'KILL', 'TYPE', 'pubsub']);

    await vi.waitFor(() => expect(lost).toBe(1));
    await vi.waitFor(() => expect(instance.ready()).toBe(true), { timeout: 5000 });
  });

  it('assinatura recusada é tentada de novo até ficar pronto', async () => {
    const admin = await createClient({ url: testEnv.REDIS_URL }).connect();
    closers.push(async () => {
      await admin.sendCommand(['ACL', 'DELUSER', 'semcanal']);
      admin.destroy();
    });
    await admin.sendCommand([
      'ACL',
      'SETUSER',
      'semcanal',
      'on',
      '>x',
      '~*',
      '+@all',
      'resetchannels',
    ]);
    const url = testEnv.REDIS_URL.replace('//', '//semcanal:x@');
    const instance = await RedisBroadcast.open(url, await redis());
    closers.unshift(() => instance.onModuleDestroy());
    expect(instance.ready()).toBe(false);

    await admin.sendCommand(['ACL', 'SETUSER', 'semcanal', '&*']);

    await vi.waitFor(() => expect(instance.ready()).toBe(true), { timeout: 5000 });
  }, 15_000);

  it('encerrar não registra perda', async () => {
    const instance = await RedisBroadcast.open(testEnv.REDIS_URL, await redis());
    const warn = vi.spyOn(Logger.prototype, 'warn');

    instance.onModuleDestroy();
    await sleep(50);

    expect(warn).not.toHaveBeenCalled();
    warn.mockRestore();
  });

  it('sobe sem Redis, sem ficar pronto', async () => {
    const connection = await RedisConnection.open('redis://127.0.0.1:1');
    const instance = await RedisBroadcast.open('redis://127.0.0.1:1', connection);
    closers.push(
      () => instance.onModuleDestroy(),
      () => connection.onModuleDestroy(),
    );

    expect(instance.ready()).toBe(false);
  }, 10_000);
});
