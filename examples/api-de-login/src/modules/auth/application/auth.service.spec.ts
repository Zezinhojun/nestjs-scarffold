import { UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';

import { InMemoryMailer } from '../../../../test/support/in-memory.mailer.js';
import { InMemoryAttemptCounter } from '../../../../test/support/in-memory-attempt.counter.js';
import { InMemoryChallengeStore } from '../../../../test/support/in-memory-challenge.store.js';
import { InMemoryDeviceStore } from '../../../../test/support/in-memory-device.store.js';
import { InMemorySessionStore } from '../../../../test/support/in-memory-session.store.js';
import { InMemoryTokenStore } from '../../../../test/support/in-memory-token.store.js';
import { InMemoryUserRepository } from '../../../../test/support/in-memory-user.repository.js';
import { AuthService } from './auth.service.js';
import { EmailService } from './email.service.js';
import { SessionService } from './session.service.js';

const build = () => {
  const users = new InMemoryUserRepository();
  const sessions = new InMemorySessionStore();
  const jwt = new JwtService({ secret: 'x'.repeat(32), signOptions: { expiresIn: 900 } });
  const attempts = new InMemoryAttemptCounter();
  const mailer = new InMemoryMailer();
  const devices = new InMemoryDeviceStore();
  const emails = new EmailService(
    users,
    sessions,
    new InMemoryTokenStore(),
    mailer,
    attempts,
    devices,
  );
  const sessionService = new SessionService(sessions, jwt, devices);
  const service = new AuthService(
    users,
    sessionService,
    attempts,
    emails,
    devices,
    new InMemoryChallengeStore(),
    mailer,
  );
  /** Cadastra e confirma. */
  const signUp = async () => {
    await service.register(email, password, 'ip');
    await emails.confirm(mailer.token(email, 'confirm'), password);
    const { challengeId } = (await service.login(email, password, 'ip', 'ua')) as {
      challengeId: string;
    };
    return (await service.verifyDevice(challengeId, mailer.code(email), 'ip', 'ua')).deviceToken;
  };
  return { users, sessions, service, sessionService, mailer, signUp };
};

const email = 'a@b.com';
const password = 'uma senha longa';

describe('AuthService', () => {
  it('não grava a senha nem o refresh token em texto', async () => {
    const { users, sessions, service, signUp } = build();
    const device = await signUp();

    const { refreshToken } = (await service.login(email, password, 'ip', 'ua', device)) as {
      refreshToken: string;
    };

    expect((await users.findByEmail(email))?.passwordHash).not.toContain(password);
    expect([...sessions.rows.values()].map((row) => row.hash)).not.toContain(refreshToken);
  });

  it('um reset no meio do login não deixa sessão com a senha antiga', async () => {
    const { users, sessions, service, signUp } = build();
    const device = await signUp();
    sessions.rows.clear();
    const create = sessions.create.bind(sessions);
    // O reset acontece entre a conferência da senha e a criação da sessão.
    vi.spyOn(sessions, 'create').mockImplementationOnce(async (session, hash, ttl) => {
      await users.setPassword(session.userId, 'outro hash');
      await sessions.deleteByUser(session.userId);
      await create(session, hash, ttl);
    });

    await expect(service.login(email, password, 'ip', 'ua', device)).rejects.toThrow(
      UnauthorizedException,
    );
    expect(sessions.rows.size).toBe(0);
  });

  describe('prazo da sessão', () => {
    const day = 24 * 60 * 60 * 1000;

    beforeEach(() => vi.useFakeTimers({ toFake: ['Date'] }));
    afterEach(() => vi.useRealTimers());

    const start = async () => {
      const { sessionService, service, signUp } = build();
      const device = await signUp();
      const tokens = await service.login(email, password, 'ip', 'ua', device);
      return { sessionService, ...(tokens as { refreshToken: string }) };
    };

    it('expira após 30 dias sem renovar', async () => {
      const { sessionService, refreshToken } = await start();

      vi.advanceTimersByTime(30 * day + 1000);

      await expect(sessionService.refresh(refreshToken)).rejects.toThrow(UnauthorizedException);
    });

    it('renovando sempre, expira 90 dias depois do login', async () => {
      const { sessionService, ...tokens } = await start();
      let { refreshToken } = tokens;

      // Dias 29, 58 e 87: todas as renovações ainda valem.
      for (let i = 0; i < 3; i++) {
        vi.setSystemTime(Date.now() + 29 * day);
        ({ refreshToken } = await sessionService.refresh(refreshToken));
      }
      vi.setSystemTime(Date.now() + 4 * day);

      await expect(sessionService.refresh(refreshToken)).rejects.toThrow(UnauthorizedException);
    });
  });
});
