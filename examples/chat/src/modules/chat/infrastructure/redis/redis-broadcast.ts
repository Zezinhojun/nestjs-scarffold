import { setTimeout as sleep } from 'node:timers/promises';

import { Logger, OnModuleDestroy } from '@nestjs/common';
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
  private readonly logger = new Logger(RedisBroadcast.name);
  private readonly listener = (payload: string) => this.deliver(payload);
  private receiving = false;
  private subscribed = false;
  private resuming = false;
  private destroyed = false;
  private retry?: NodeJS.Timeout;
  private lastFailure = '';
  private onReceiving: () => void = () => undefined;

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
    const receiving = new Promise<void>((resolve) => (this.onReceiving = resolve));
    this.subscriber.on('error', (error: Error) => this.drop(error.message));
    this.subscriber.on('end', () => this.drop('conexão encerrada'));
    this.subscriber.on('ready', () => void this.resume());
    this.subscriber.connect().catch(() => undefined);
    // Sem Redis a aplicação sobe mesmo assim, e fica sem estar pronta.
    await Promise.race([receiving, sleep(2000, undefined, { ref: false })]);
  }

  /** Assina, ou confirma que a assinatura voltou; falhando, tenta de novo. */
  private async resume(): Promise<void> {
    if (this.resuming || this.destroyed) return;
    this.resuming = true;
    try {
      if (this.subscribed) {
        // O ping entra na fila depois da reassinatura: respondido, já está recebendo.
        await this.subscriber.ping();
      } else {
        await this.subscriber.subscribe(channel, this.listener);
        this.subscribed = true;
      }
      this.receiving = true;
      this.lastFailure = '';
      this.logger.log('Recebendo mensagens pelo Redis');
      this.onReceiving();
    } catch (error) {
      this.report((error as Error).message);
      this.schedule();
    } finally {
      this.resuming = false;
    }
  }

  private schedule(): void {
    if (this.destroyed) return;
    this.retry ??= setTimeout(() => {
      this.retry = undefined;
      void this.resume();
    }, 1000);
  }

  /** Uma linha por motivo, não uma por tentativa. */
  private report(failure: string): void {
    if (failure !== this.lastFailure) this.logger.warn(`Sem receber pelo Redis: ${failure}`);
    this.lastFailure = failure;
  }

  private drop(failure: string): void {
    if (this.destroyed) return;
    this.report(failure);
    // Um erro nem sempre derruba a conexão: sem `ready` depois, só a nova tentativa resolve.
    this.schedule();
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
    this.destroyed = true;
    clearTimeout(this.retry);
    this.receiving = false;
    this.subscriber.destroy();
  }
}
