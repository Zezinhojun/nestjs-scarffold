import { Injectable } from '@nestjs/common';

import { Challenge, ChallengeStore } from '../../domain/challenge.store.js';
import { RedisConnection } from './redis.connection.js';

const answer = `
local row = redis.call('HMGET', KEYS[1], 'code', 'userId', 'passwordHash')
if not row[1] then return nil end
if row[1] == ARGV[1] then
  redis.call('DEL', KEYS[1])
  return { row[2], row[3] }
end
if redis.call('HINCRBY', KEYS[1], 'errors', 1) >= 5 then redis.call('DEL', KEYS[1]) end
return nil
`;

const keyOf = (id: string) => `challenge:${id}`;

@Injectable()
export class RedisChallengeStore implements ChallengeStore {
  constructor(private readonly redis: RedisConnection) {}

  async create(
    id: string,
    { userId, passwordHash }: Challenge,
    codeHash: string,
    ttl: number,
  ): Promise<void> {
    await this.redis.run((client) =>
      client
        .multi()
        .hSet(keyOf(id), { userId, passwordHash, code: codeHash })
        .expire(keyOf(id), ttl)
        .exec(),
    );
  }

  async answer(id: string, codeHash: string): Promise<Challenge | null> {
    const row = (await this.redis.run((client) =>
      client.eval(answer, { keys: [keyOf(id)], arguments: [codeHash] }),
    )) as [string, string] | null;
    return row ? { userId: row[0], passwordHash: row[1] } : null;
  }
}
