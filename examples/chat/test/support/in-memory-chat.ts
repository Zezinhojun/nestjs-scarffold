import { Broadcast } from '../../src/modules/chat/domain/broadcast.js';
import { ChatMessage } from '../../src/modules/chat/domain/message.js';
import { MessageRepository } from '../../src/modules/chat/domain/message.repository.js';
import { ProfileRepository } from '../../src/modules/chat/domain/profile.repository.js';
import { SendCounter } from '../../src/modules/chat/domain/send.counter.js';

export class InMemoryProfileRepository implements ProfileRepository {
  private readonly nicknames = new Map<string, string>();

  find(userId: string): Promise<string | null> {
    return Promise.resolve(this.nicknames.get(userId) ?? null);
  }

  claim(userId: string, nickname: string): Promise<'ok' | 'taken' | 'already'> {
    if (this.nicknames.has(userId)) return Promise.resolve('already');
    if ([...this.nicknames.values()].includes(nickname)) return Promise.resolve('taken');
    this.nicknames.set(userId, nickname);
    return Promise.resolve('ok');
  }
}

export class InMemoryMessageRepository implements MessageRepository {
  private readonly rows: ChatMessage[] = [];

  add(message: Omit<ChatMessage, 'id'>): Promise<ChatMessage> {
    const saved = { ...message, id: this.rows.length + 1 };
    this.rows.push(saved);
    return Promise.resolve({ ...saved });
  }

  last(room: string, count: number): Promise<ChatMessage[]> {
    return Promise.resolve(this.rows.filter((row) => row.room === room).slice(-count));
  }
}

export class InMemorySendCounter implements SendCounter {
  private readonly rows = new Map<string, { total: number; expiresAt: number }>();

  hit(userId: string, windowSeconds: number): Promise<number> {
    let row = this.rows.get(userId);
    if (!row || row.expiresAt <= Date.now()) {
      row = { total: 0, expiresAt: Date.now() + windowSeconds * 1000 };
      this.rows.set(userId, row);
    }
    row.total += 1;
    return Promise.resolve(row.total);
  }
}

type Listener = { onMessage: (message: ChatMessage) => void; onLost: () => void };

/** Um canal em memória; `peer` é outra instância ligada nele. */
export class InMemoryBroadcast implements Broadcast {
  up = true;

  constructor(private readonly listeners: Listener[] = []) {}

  peer(): InMemoryBroadcast {
    return new InMemoryBroadcast(this.listeners);
  }

  ready(): boolean {
    return this.up;
  }

  publish(message: ChatMessage): Promise<void> {
    for (const { onMessage } of this.listeners) onMessage({ ...message });
    return Promise.resolve();
  }

  subscribe(onMessage: (message: ChatMessage) => void, onLost: () => void): void {
    this.listeners.push({ onMessage, onLost });
  }

  lose(): void {
    this.up = false;
    for (const { onLost } of this.listeners) onLost();
  }
}
