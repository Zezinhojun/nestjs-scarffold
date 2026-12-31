import { Injectable } from '@nestjs/common';

import { SendCounter } from '../../domain/send.counter.js';
import { RedisConnection } from './redis.connection.js';

const hit = `
local total = redis.call('INCR', KEYS[1])
if total == 1 then redis.call('EXPIRE', KEYS[1], ARGV[1]) end
return total
`;

@Injectable()
export class RedisSendCounter implements SendCounter {
  constructor(private readonly redis: RedisConnection) {}

  async hit(userId: string, windowSeconds: number): Promise<number> {
    const total = await this.redis.run((client) =>
      client.eval(hit, { keys: [`sends:${userId}`], arguments: [String(windowSeconds)] }),
    );
    return Number(total);
  }
}
