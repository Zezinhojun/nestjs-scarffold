import { Injectable } from '@nestjs/common';

import { TokenPurpose, TokenStore } from '../../domain/token.store.js';
import { RedisConnection } from './redis.connection.js';

const issue = `
local previous = redis.call('GET', KEYS[1])
if previous then redis.call('DEL', ARGV[4] .. previous) end
redis.call('SET', KEYS[1], ARGV[1], 'EX', ARGV[3])
redis.call('SET', ARGV[4] .. ARGV[1], ARGV[2], 'EX', ARGV[3])
return 1
`;

const prefix = (purpose: TokenPurpose) => `token:${purpose}:`;

@Injectable()
export class RedisTokenStore implements TokenStore {
  constructor(private readonly redis: RedisConnection) {}

  async issue(purpose: TokenPurpose, userId: string, hash: string, ttl: number): Promise<void> {
    await this.redis.run((client) =>
      client.eval(issue, {
        keys: [`token-of:${purpose}:${userId}`],
        arguments: [hash, userId, String(ttl), prefix(purpose)],
      }),
    );
  }

  find(purpose: TokenPurpose, hash: string): Promise<string | null> {
    return this.redis.run((client) => client.get(prefix(purpose) + hash));
  }

  consume(purpose: TokenPurpose, hash: string): Promise<string | null> {
    return this.redis.run((client) => client.getDel(prefix(purpose) + hash));
  }
}
