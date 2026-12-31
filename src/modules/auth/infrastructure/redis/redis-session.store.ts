import { Injectable } from '@nestjs/common';

import { Session, SessionStore } from '../../domain/session.store.js';
import { RedisConnection } from './redis.connection.js';

const rotate = `
local current = redis.call('HGET', KEYS[1], 'hash')
if not current then return 0 end
if current ~= ARGV[1] then
  redis.call('DEL', KEYS[1])
  return 0
end
redis.call('HSET', KEYS[1], 'hash', ARGV[2])
redis.call('EXPIRE', KEYS[1], ARGV[3])
return 1
`;

const keyOf = (id: string) => `session:${id}`;

@Injectable()
export class RedisSessionStore implements SessionStore {
  constructor(private readonly redis: RedisConnection) {}

  async create({ id, userId, createdAt }: Session, hash: string, ttl: number): Promise<void> {
    await this.redis.run((client) =>
      client
        .multi()
        .hSet(keyOf(id), { userId, createdAt: String(createdAt), hash })
        .expire(keyOf(id), ttl)
        .exec(),
    );
  }

  async find(id: string): Promise<Session | null> {
    const row = await this.redis.run((client) => client.hGetAll(keyOf(id)));
    const { userId, createdAt } = row;
    return userId ? { id, userId, createdAt: Number(createdAt) } : null;
  }

  async rotate(id: string, oldHash: string, newHash: string, ttl: number): Promise<boolean> {
    const result = await this.redis.run((client) =>
      client.eval(rotate, { keys: [keyOf(id)], arguments: [oldHash, newHash, String(ttl)] }),
    );
    return result === 1;
  }

  async delete(id: string): Promise<void> {
    await this.redis.run((client) => client.del(keyOf(id)));
  }
}
