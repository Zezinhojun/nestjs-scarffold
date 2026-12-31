import { setTimeout as sleep } from 'node:timers/promises';

import { OnModuleDestroy } from '@nestjs/common';
import { createClient } from 'redis';

import { Broadcast } from '../../domain/broadcast.js';
import { ChatMessage } from '../../domain/message.js';
import { RedisConnection } from './redis.connection.js';

const channel = 'chat:messages';

const build = (url: string) =>
  createClient({
    url,
    // Uma rede muda não gera erro: o ping mantém o tráfego e o silêncio derruba o socket.
    pingInterval: 2000,
    socket: {
      socketTimeout: 5000,
      // O padrão não reconecta depois de um socket mudo.
      reconnectStrategy: (retries) => Math.min(retries * 100, 2000),
    },
  });

/** O canal do Redis exige uma conexão só para assinar. */
export class RedisBroadcast implements Broadcast, OnModuleDestroy {
  private readonly listeners: ((message: ChatMessage) => void)[] = [];
  private readonly lost: (() => void)[] = [];
  private receiving = false;
  private subscribed = false;

  private constructor(
    private readonly subscriber: ReturnType<typeof build>,
    private readonly redis: RedisConnection,
  ) {}

  static async open(url: string, redis: RedisConnection): Promise<RedisBroadcast> {
    const broadcast = new RedisBroadcast(build(url), redis);
    await broadcast.start();
    return broadcast;
  }

  private async start(): Promise<void> {
    this.subscriber.on('error', () => this.drop());
    this.subscriber.on('end', () => this.drop());
    this.subscriber.on('ready', () => void this.resume());

    const subscribing = this.subscriber
      .connect()
      .then(() => this.subscriber.subscribe(channel, (payload) => this.deliver(payload)))
      .then(() => {
        this.subscribed = true;
        this.receiving = true;
      })
      .catch(() => undefined);
    // Sem Redis a aplicação sobe mesmo assim, e fica sem estar pronta.
    await Promise.race([subscribing, sleep(2000, undefined, { ref: false })]);
  }

  private async resume(): Promise<void> {
    if (!this.subscribed) return;
    // O ping entra na fila depois da reassinatura: respondido, já está recebendo.
    await this.subscriber
      .ping()
      .then(() => (this.receiving = true))
      .catch(() => undefined);
  }

  private drop(): void {
    if (!this.receiving) return;
    this.receiving = false;
    for (const notify of this.lost) notify();
  }

  private deliver(payload: string): void {
    const message = JSON.parse(payload) as ChatMessage;
    message.sentAt = new Date(message.sentAt);
    for (const listener of this.listeners) listener(message);
  }

  ready(): boolean {
    return this.receiving;
  }

  async publish(message: ChatMessage): Promise<void> {
    await this.redis.run((client) => client.publish(channel, JSON.stringify(message)));
  }

  subscribe(onMessage: (message: ChatMessage) => void, onLost: () => void): void {
    this.listeners.push(onMessage);
    this.lost.push(onLost);
  }

  onModuleDestroy(): void {
    this.receiving = false;
    this.subscriber.destroy();
  }
}
