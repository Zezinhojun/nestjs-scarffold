import { Injectable } from '@nestjs/common';

import { AttemptCounter } from '../../domain/attempt.counter.js';
import { RedisConnection } from './redis.connection.js';

const hit = `
local total = redis.call('INCR', KEYS[1])
if total == 1 then redis.call('EXPIRE', KEYS[1], ARGV[1]) end
return total
`;

@Injectable()
export class RedisAttemptCounter implements AttemptCounter {
  constructor(private readonly redis: RedisConnection) {}

  async hit(key: string, windowSeconds: number): Promise<number> {
    const total = await this.redis.run((client) =>
      client.eval(hit, { keys: [`attempts:${key}`], arguments: [String(windowSeconds)] }),
    );
    return Number(total);
  }

  async reset(key: string): Promise<void> {
    await this.redis.run((client) => client.del(`attempts:${key}`));
  }
}
