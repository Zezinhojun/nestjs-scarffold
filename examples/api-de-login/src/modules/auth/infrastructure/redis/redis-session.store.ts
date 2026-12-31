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
redis.call('HSET', KEYS[1], 'hash', ARGV[2], 'lastUsedAt', ARGV[4])
redis.call('EXPIRE', KEYS[1], ARGV[3])
return 1
`;

const deleteByUser = `
for _, id in ipairs(redis.call('SMEMBERS', KEYS[1])) do
  redis.call('DEL', 'session:' .. id)
end
redis.call('DEL', KEYS[1])
return 1
`;

const keyOf = (id: string) => `session:${id}`;
const userKeyOf = (userId: string) => `user-sessions:${userId}`;
// O índice dura o máximo de uma sessão; renovado a cada login.
const indexSeconds = 90 * 24 * 60 * 60;

@Injectable()
export class RedisSessionStore implements SessionStore {
  constructor(private readonly redis: RedisConnection) {}

  async create(session: Session, hash: string, ttl: number): Promise<void> {
    const { id, userId, createdAt, lastUsedAt, userAgent, ip, deviceHash } = session;
    await this.redis.run((client) =>
      client
        .multi()
        .hSet(keyOf(id), {
          userId,
          createdAt: String(createdAt),
          lastUsedAt: String(lastUsedAt),
          userAgent,
          ip,
          deviceHash,
          hash,
        })
        .expire(keyOf(id), ttl)
        .sAdd(userKeyOf(userId), id)
        .expire(userKeyOf(userId), indexSeconds)
        .exec(),
    );
  }

  async find(id: string): Promise<Session | null> {
    const row = await this.redis.run((client) => client.hGetAll(keyOf(id)));
    const { userId, createdAt, lastUsedAt, userAgent = '', ip = '', deviceHash = '' } = row;
    if (!userId) return null;

    return {
      id,
      userId,
      createdAt: Number(createdAt),
      lastUsedAt: Number(lastUsedAt),
      userAgent,
      ip,
      deviceHash,
    };
  }

  async rotate(id: string, oldHash: string, newHash: string, ttl: number): Promise<boolean> {
    const result = await this.redis.run((client) =>
      client.eval(rotate, {
        keys: [keyOf(id)],
        arguments: [oldHash, newHash, String(ttl), String(Date.now())],
      }),
    );
    return result === 1;
  }

  async delete(id: string): Promise<void> {
    await this.redis.run((client) => client.del(keyOf(id)));
  }

  async deleteByUser(userId: string): Promise<void> {
    await this.redis.run((client) => client.eval(deleteByUser, { keys: [userKeyOf(userId)] }));
  }

  async listByUser(userId: string): Promise<Session[]> {
    const ids = await this.redis.run((client) => client.sMembers(userKeyOf(userId)));
    const found = await Promise.all(ids.map((id) => this.find(id)));
    const dead = ids.filter((_, index) => !found[index]);
    if (dead.length > 0) {
      await this.redis.run((client) => client.sRem(userKeyOf(userId), dead));
    }

    return found.filter((session) => session !== null).sort((a, b) => a.createdAt - b.createdAt);
  }
}
