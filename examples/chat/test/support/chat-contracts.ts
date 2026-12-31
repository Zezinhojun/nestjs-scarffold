import { Broadcast } from '../../src/modules/chat/domain/broadcast.js';
import { ChatMessage } from '../../src/modules/chat/domain/message.js';
import { MessageRepository } from '../../src/modules/chat/domain/message.repository.js';
import { ProfileRepository } from '../../src/modules/chat/domain/profile.repository.js';
import { SendCounter } from '../../src/modules/chat/domain/send.counter.js';

export const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

export function profileContract(name: string, create: () => Promise<ProfileRepository>): void {
  describe(`contrato de apelidos: ${name}`, () => {
    let profiles: ProfileRepository;
    beforeEach(async () => {
      profiles = await create();
    });

    it('guarda um apelido fixo por usuário', async () => {
      await expect(profiles.find('u1')).resolves.toBeNull();
      await expect(profiles.claim('u1', 'ana')).resolves.toBe('ok');
      await expect(profiles.claim('u1', 'bia')).resolves.toBe('already');
      await expect(profiles.claim('u2', 'ana')).resolves.toBe('taken');
      await expect(profiles.find('u1')).resolves.toBe('ana');
    });

    it('dois usuários pedindo o mesmo apelido ao mesmo tempo: um leva', async () => {
      const results = await Promise.all([profiles.claim('u1', 'ana'), profiles.claim('u2', 'ana')]);

      expect(results.sort()).toEqual(['ok', 'taken']);
    });
  });
}

export function messageContract(name: string, create: () => Promise<MessageRepository>): void {
  describe(`contrato de mensagens: ${name}`, () => {
    const message = { room: 'a', userId: 'u1', nickname: 'ana', sentAt: new Date(1000) };

    it('devolve as últimas da sala, da mais antiga para a mais nova', async () => {
      const messages = await create();
      for (const text of ['1', '2', '3']) await messages.add({ ...message, text });
      await messages.add({ ...message, room: 'b', text: 'outra' });

      const last = await messages.last('a', 2);

      const [second, third] = last;
      expect(last).toEqual([
        { ...message, text: '2', id: second.id },
        { ...message, text: '3', id: third.id },
      ]);
      expect(third.id).toBeGreaterThan(second.id);
    });
  });
}

export function counterContract(name: string, create: () => Promise<SendCounter>): void {
  describe(`contrato do contador de envios: ${name}`, () => {
    it('conta por usuário e zera quando a janela passa', async () => {
      const counter = await create();

      const totals = await Promise.all([1, 2, 3].map(() => counter.hit('u1', 1)));

      expect(totals.sort()).toEqual([1, 2, 3]);
      await expect(counter.hit('u2', 1)).resolves.toBe(1);
      await sleep(1100);
      await expect(counter.hit('u1', 1)).resolves.toBe(1);
    });
  });
}

/** `open` devolve duas pontas do mesmo canal, como duas instâncias. */
export function broadcastContract(name: string, open: () => Promise<[Broadcast, Broadcast]>): void {
  describe(`contrato do repasse: ${name}`, () => {
    it('entrega em todas as instâncias, inclusive na de origem', async () => {
      const [a, b] = await open();
      const seen: [ChatMessage[], ChatMessage[]] = [[], []];
      a.subscribe(
        (message) => seen[0].push(message),
        () => undefined,
      );
      b.subscribe(
        (message) => seen[1].push(message),
        () => undefined,
      );
      const message = {
        id: 1,
        room: 'a',
        userId: 'u1',
        nickname: 'ana',
        text: 'oi',
        sentAt: new Date(1000),
      };

      expect(a.ready()).toBe(true);
      await a.publish(message);

      await vi.waitFor(() => expect(seen).toEqual([[message], [message]]));
    });
  });
}
