import { AttemptCounter } from '../../src/modules/auth/domain/attempt.counter.js';
import { SessionStore } from '../../src/modules/auth/domain/session.store.js';

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

export function sessionStoreContract(name: string, create: () => Promise<SessionStore>): void {
  describe(`contrato de sessões: ${name}`, () => {
    const session = { id: 's1', userId: 'u1', createdAt: 1000 };
    let store: SessionStore;

    beforeEach(async () => {
      store = await create();
    });

    it('troca o hash uma vez; reusar o antigo apaga a sessão', async () => {
      await store.create(session, 'h1', 60);

      await expect(store.rotate('s1', 'h1', 'h2', 60)).resolves.toBe(true);
      await expect(store.find('s1')).resolves.toEqual(session);
      await expect(store.rotate('s1', 'h1', 'h3', 60)).resolves.toBe(false);
      await expect(store.find('s1')).resolves.toBeNull();
    });

    it('em duas trocas simultâneas, só uma vale', async () => {
      await store.create(session, 'h1', 60);

      const results = await Promise.all([
        store.rotate('s1', 'h1', 'h2', 60),
        store.rotate('s1', 'h1', 'h3', 60),
      ]);

      expect(results.filter(Boolean)).toHaveLength(1);
    });

    it('não cria sessão ao trocar um id ausente', async () => {
      await expect(store.rotate('x', 'h1', 'h2', 60)).resolves.toBe(false);
      await expect(store.find('x')).resolves.toBeNull();
    });

    it('apaga', async () => {
      await store.create(session, 'h1', 60);
      await store.delete('s1');

      await expect(store.find('s1')).resolves.toBeNull();
    });

    it('expira', async () => {
      await store.create(session, 'h1', 1);
      await sleep(1100);

      await expect(store.find('s1')).resolves.toBeNull();
    });
  });
}

export function attemptCounterContract(name: string, create: () => Promise<AttemptCounter>): void {
  describe(`contrato do contador: ${name}`, () => {
    let counter: AttemptCounter;

    beforeEach(async () => {
      counter = await create();
    });

    it('conta somas simultâneas sem perder nenhuma', async () => {
      const totals = await Promise.all(Array.from({ length: 20 }, () => counter.hit('k', 60)));

      expect(totals.sort((a, b) => a - b)).toEqual(Array.from({ length: 20 }, (_, i) => i + 1));
    });

    it('zera no reset e quando a janela expira', async () => {
      await counter.hit('k', 1);
      await counter.reset('k');
      await expect(counter.hit('k', 1)).resolves.toBe(1);
      await sleep(1100);
      await expect(counter.hit('k', 1)).resolves.toBe(1);
    });
  });
}
