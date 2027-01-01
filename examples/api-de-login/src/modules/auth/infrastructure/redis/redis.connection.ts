import { setTimeout as sleep } from 'node:timers/promises';

import { OnModuleDestroy, ServiceUnavailableException } from '@nestjs/common';
import { createClient } from 'redis';

// Sem fila de espera: desconectado, o comando falha na hora.
const build = (url: string) => createClient({ url, disableOfflineQueue: true });

type Client = ReturnType<typeof build>;

const timeoutMs = 2000;

export class RedisConnection implements OnModuleDestroy {
  private constructor(private readonly client: Client) {}

  /** Não falha se o Redis estiver fora: os comandos é que respondem 503. */
  static async open(url: string): Promise<RedisConnection> {
    const client = build(url);
    client.on('error', () => undefined);
    const connecting = client.connect().catch(() => undefined);
    await Promise.race([connecting, sleep(timeoutMs, undefined, { ref: false })]);
    return new RedisConnection(client);
  }

  async run<R>(command: (client: Client) => Promise<R>): Promise<R> {
    const expired = new AbortController();
    try {
      return await Promise.race([
        command(this.client),
        // Redis que aceita a conexão e não responde.
        sleep(timeoutMs, undefined, { signal: expired.signal }).then(() => {
          throw new Error('Redis sem resposta');
        }),
      ]);
    } catch (cause) {
      throw new ServiceUnavailableException('Sessões indisponíveis', { cause });
    } finally {
      expired.abort();
    }
  }

  onModuleDestroy(): void {
    this.client.destroy();
  }
}
