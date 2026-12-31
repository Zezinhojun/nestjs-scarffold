import { UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';

import { InMemoryMailer } from '../../../../test/support/in-memory.mailer.js';
import { InMemoryAttemptCounter } from '../../../../test/support/in-memory-attempt.counter.js';
import { InMemorySessionStore } from '../../../../test/support/in-memory-session.store.js';
import { InMemoryTokenStore } from '../../../../test/support/in-memory-token.store.js';
import { InMemoryUserRepository } from '../../../../test/support/in-memory-user.repository.js';
import { AuthService } from './auth.service.js';
import { EmailService } from './email.service.js';

const build = () => {
  const users = new InMemoryUserRepository();
  const sessions = new InMemorySessionStore();
  const jwt = new JwtService({ secret: 'x'.repeat(32), signOptions: { expiresIn: 900 } });
  const attempts = new InMemoryAttemptCounter();
  const mailer = new InMemoryMailer();
  const emails = new EmailService(users, new InMemoryTokenStore(), mailer, attempts);
  const service = new AuthService(users, sessions, attempts, jwt, emails);
  /** Cadastra e confirma. */
  const signUp = async () => {
    await service.register(email, password, 'ip');
    await emails.confirm(mailer.token(email, 'confirm'), password);
  };
  return { users, sessions, service, emails, mailer, signUp };
};

const email = 'a@b.com';
const password = 'uma senha longa';

describe('AuthService', () => {
  it('não grava a senha nem o refresh token em texto', async () => {
    const { users, sessions, service, signUp } = build();
    await signUp();

    const { refreshToken } = await service.login(email, password, 'ip');

    expect((await users.findByEmail(email))?.passwordHash).not.toContain(password);
    expect([...sessions.rows.values()].map((row) => row.hash)).not.toContain(refreshToken);
  });

  describe('prazo da sessão', () => {
    const day = 24 * 60 * 60 * 1000;

    beforeEach(() => vi.useFakeTimers({ toFake: ['Date'] }));
    afterEach(() => vi.useRealTimers());

    const start = async () => {
      const { service, signUp } = build();
      await signUp();
      return { service, ...(await service.login(email, password, 'ip')) };
    };

    it('expira após 30 dias sem renovar', async () => {
      const { service, refreshToken } = await start();

      vi.advanceTimersByTime(30 * day + 1000);

      await expect(service.refresh(refreshToken)).rejects.toThrow(UnauthorizedException);
    });

    it('renovando sempre, expira 90 dias depois do login', async () => {
      const { service, ...tokens } = await start();
      let { refreshToken } = tokens;

      // Dias 29, 58 e 87: todas as renovações ainda valem.
      for (let i = 0; i < 3; i++) {
        vi.setSystemTime(Date.now() + 29 * day);
        ({ refreshToken } = await service.refresh(refreshToken));
      }
      vi.setSystemTime(Date.now() + 4 * day);

      await expect(service.refresh(refreshToken)).rejects.toThrow(UnauthorizedException);
    });
  });
});
