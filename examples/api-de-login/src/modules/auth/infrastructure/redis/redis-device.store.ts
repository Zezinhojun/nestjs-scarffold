import { Injectable } from '@nestjs/common';

import { DeviceStore } from '../../domain/device.store.js';
import { RedisConnection } from './redis.connection.js';

const forgetAll = `
for _, hash in ipairs(redis.call('SMEMBERS', KEYS[1])) do
  redis.call('DEL', ARGV[1] .. hash)
end
redis.call('DEL', KEYS[1])
return 1
`;

const prefix = (userId: string) => `device:${userId}:`;
const indexOf = (userId: string) => `user-devices:${userId}`;

@Injectable()
export class RedisDeviceStore implements DeviceStore {
  constructor(private readonly redis: RedisConnection) {}

  async remember(userId: string, hash: string, ttl: number): Promise<void> {
    await this.redis.run((client) =>
      client
        .multi()
        .set(prefix(userId) + hash, '1', { EX: ttl })
        .sAdd(indexOf(userId), hash)
        .expire(indexOf(userId), ttl)
        .exec(),
    );
  }

  async touch(userId: string, hash: string, ttl: number): Promise<boolean> {
    const known = await this.redis.run((client) => client.expire(prefix(userId) + hash, ttl));
    if (!known) return false;
    // O índice não pode vencer antes do dispositivo, senão `forgetAll` o perderia.
    await this.redis.run((client) => client.expire(indexOf(userId), ttl));
    return true;
  }

  async forget(userId: string, hash: string): Promise<void> {
    await this.redis.run((client) => client.del(prefix(userId) + hash));
  }

  async forgetAll(userId: string): Promise<void> {
    await this.redis.run((client) =>
      client.eval(forgetAll, { keys: [indexOf(userId)], arguments: [prefix(userId)] }),
    );
  }
}
