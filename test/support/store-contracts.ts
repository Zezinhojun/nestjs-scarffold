import { AttemptCounter } from '../../src/modules/auth/domain/attempt.counter.js';
import { ChallengeStore } from '../../src/modules/auth/domain/challenge.store.js';
import { DeviceStore } from '../../src/modules/auth/domain/device.store.js';
import { SessionStore } from '../../src/modules/auth/domain/session.store.js';
import { TokenStore } from '../../src/modules/auth/domain/token.store.js';

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

export function sessionStoreContract(name: string, create: () => Promise<SessionStore>): void {
  describe(`contrato de sessões: ${name}`, () => {
    const session = {
      id: 's1',
      userId: 'u1',
      createdAt: 1000,
      lastUsedAt: 1000,
      userAgent: 'ua',
      ip: '1.2.3.4',
      deviceHash: 'd1',
    };
    let store: SessionStore;

    beforeEach(async () => {
      store = await create();
    });

    it('troca o hash uma vez; reusar o antigo apaga a sessão', async () => {
      await store.create(session, 'h1', 60);

      await expect(store.rotate('s1', 'h1', 'h2', 60)).resolves.toBe(true);
      const rotated = await store.find('s1');
      expect(rotated).toEqual({ ...session, lastUsedAt: rotated?.lastUsedAt });
      expect(rotated?.lastUsedAt).toBeGreaterThan(session.lastUsedAt);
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

    it('apaga todas as sessões de um usuário, e só dele', async () => {
      await store.create(session, 'h1', 60);
      await store.create({ ...session, id: 's2' }, 'h2', 60);
      await store.create({ ...session, id: 's3', userId: 'u2' }, 'h3', 60);

      await store.deleteByUser('u1');

      await expect(store.find('s1')).resolves.toBeNull();
      await expect(store.find('s2')).resolves.toBeNull();
      await expect(store.find('s3')).resolves.not.toBeNull();
    });

    it('lista só as sessões vivas do usuário', async () => {
      await store.create(session, 'h1', 60);
      await store.create({ ...session, id: 's2' }, 'h2', 60);
      await store.create({ ...session, id: 's3', userId: 'u2' }, 'h3', 60);
      await store.delete('s2');

      await expect(store.listByUser('u1')).resolves.toEqual([session]);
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

export function tokenStoreContract(name: string, create: () => Promise<TokenStore>): void {
  describe(`contrato de tokens: ${name}`, () => {
    let tokens: TokenStore;

    beforeEach(async () => {
      tokens = await create();
    });

    it('um token novo invalida o anterior do mesmo propósito', async () => {
      await tokens.issue('confirm', 'u1', 'a', 60);
      await tokens.issue('reset', 'u1', 'r', 60);
      await tokens.issue('confirm', 'u1', 'b', 60);

      await expect(tokens.find('confirm', 'a')).resolves.toBeNull();
      await expect(tokens.find('confirm', 'b')).resolves.toBe('u1');
      await expect(tokens.find('reset', 'r')).resolves.toBe('u1');
      await expect(tokens.find('reset', 'b')).resolves.toBeNull();
    });

    it('em dois consumos simultâneos, só um leva', async () => {
      await tokens.issue('reset', 'u1', 'a', 60);

      const results = await Promise.all([
        tokens.consume('reset', 'a'),
        tokens.consume('reset', 'a'),
      ]);

      expect(results.filter(Boolean)).toEqual(['u1']);
      await expect(tokens.find('reset', 'a')).resolves.toBeNull();
    });

    it('expira', async () => {
      await tokens.issue('confirm', 'u1', 'a', 1);
      await sleep(1100);

      await expect(tokens.find('confirm', 'a')).resolves.toBeNull();
    });
  });
}

export function deviceStoreContract(name: string, create: () => Promise<DeviceStore>): void {
  describe(`contrato de dispositivos: ${name}`, () => {
    let devices: DeviceStore;

    beforeEach(async () => {
      devices = await create();
    });

    it('só o dono conhece, até ser esquecido', async () => {
      await devices.remember('u1', 'a', 60);
      await devices.remember('u1', 'b', 60);

      await expect(devices.touch('u1', 'a', 60)).resolves.toBe(true);
      await expect(devices.touch('u2', 'a', 60)).resolves.toBe(false);
      await devices.forget('u1', 'a');
      await expect(devices.touch('u1', 'a', 60)).resolves.toBe(false);
      await devices.forgetAll('u1');
      await expect(devices.touch('u1', 'b', 60)).resolves.toBe(false);
    });

    it('expira', async () => {
      await devices.remember('u1', 'a', 1);
      await sleep(1100);

      await expect(devices.touch('u1', 'a', 60)).resolves.toBe(false);
    });
  });
}

export function challengeStoreContract(name: string, create: () => Promise<ChallengeStore>): void {
  describe(`contrato de desafios: ${name}`, () => {
    const challenge = { userId: 'u1', passwordHash: 'p' };
    let challenges: ChallengeStore;

    beforeEach(async () => {
      challenges = await create();
    });

    it('o código certo vale uma vez, mesmo em paralelo', async () => {
      await challenges.create('c1', challenge, 'ok', 60);

      const results = await Promise.all([
        challenges.answer('c1', 'ok'),
        challenges.answer('c1', 'ok'),
      ]);

      expect(results.filter(Boolean)).toEqual([challenge]);
    });

    it('aceita depois de 4 erros e não depois de 5', async () => {
      await challenges.create('c1', challenge, 'ok', 60);
      await challenges.create('c2', challenge, 'ok', 60);
      for (let i = 0; i < 4; i++) await challenges.answer('c1', 'x');
      for (let i = 0; i < 5; i++) await challenges.answer('c2', 'x');

      await expect(challenges.answer('c1', 'ok')).resolves.toEqual(challenge);
      await expect(challenges.answer('c2', 'ok')).resolves.toBeNull();
    });

    it('expira', async () => {
      await challenges.create('c1', challenge, 'ok', 1);
      await sleep(1100);

      await expect(challenges.answer('c1', 'ok')).resolves.toBeNull();
    });
  });
}
