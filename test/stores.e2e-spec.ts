import { ServiceUnavailableException } from '@nestjs/common';

import { RedisConnection } from './../src/modules/auth/infrastructure/redis/redis.connection.js';
import { RedisAttemptCounter } from './../src/modules/auth/infrastructure/redis/redis-attempt.counter.js';
import { RedisChallengeStore } from './../src/modules/auth/infrastructure/redis/redis-challenge.store.js';
import { RedisDeviceStore } from './../src/modules/auth/infrastructure/redis/redis-device.store.js';
import { RedisSessionStore } from './../src/modules/auth/infrastructure/redis/redis-session.store.js';
import { RedisTokenStore } from './../src/modules/auth/infrastructure/redis/redis-token.store.js';
import { InMemoryAttemptCounter } from './support/in-memory-attempt.counter.js';
import { InMemoryChallengeStore } from './support/in-memory-challenge.store.js';
import { InMemoryDeviceStore } from './support/in-memory-device.store.js';
import { InMemorySessionStore } from './support/in-memory-session.store.js';
import { InMemoryTokenStore } from './support/in-memory-token.store.js';
import {
  attemptCounterContract,
  challengeStoreContract,
  deviceStoreContract,
  sessionStoreContract,
  tokenStoreContract,
} from './support/store-contracts.js';
import { testEnv } from './support/test-env.js';

let connection: RedisConnection | undefined;

const open = async (): Promise<RedisConnection> => {
  connection = await RedisConnection.open(testEnv.REDIS_URL);
  await connection.run((client) => client.flushDb());
  return connection;
};

afterEach(() => {
  connection?.onModuleDestroy();
  connection = undefined;
});

sessionStoreContract('em memória', () => Promise.resolve(new InMemorySessionStore()));
sessionStoreContract('Redis', async () => new RedisSessionStore(await open()));
attemptCounterContract('em memória', () => Promise.resolve(new InMemoryAttemptCounter()));
attemptCounterContract('Redis', async () => new RedisAttemptCounter(await open()));

tokenStoreContract('em memória', () => Promise.resolve(new InMemoryTokenStore()));
tokenStoreContract('Redis', async () => new RedisTokenStore(await open()));

deviceStoreContract('em memória', () => Promise.resolve(new InMemoryDeviceStore()));
deviceStoreContract('Redis', async () => new RedisDeviceStore(await open()));
challengeStoreContract('em memória', () => Promise.resolve(new InMemoryChallengeStore()));
challengeStoreContract('Redis', async () => new RedisChallengeStore(await open()));

describe('Redis fora do ar', () => {
  it('sobe mesmo assim e responde indisponível', async () => {
    connection = await RedisConnection.open('redis://127.0.0.1:1');

    await expect(new RedisSessionStore(connection).find('s1')).rejects.toBeInstanceOf(
      ServiceUnavailableException,
    );
  }, 10_000);
});
