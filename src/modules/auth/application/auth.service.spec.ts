import { JwtService } from '@nestjs/jwt';

import { InMemoryAttemptCounter } from '../../../../test/support/in-memory-attempt.counter.js';
import { InMemorySessionStore } from '../../../../test/support/in-memory-session.store.js';
import { InMemoryUserRepository } from '../../../../test/support/in-memory-user.repository.js';
import { AuthService } from './auth.service.js';

const build = () => {
  const users = new InMemoryUserRepository();
  const sessions = new InMemorySessionStore();
  const jwt = new JwtService({ secret: 'x'.repeat(32), signOptions: { expiresIn: 900 } });
  const service = new AuthService(users, sessions, new InMemoryAttemptCounter(), jwt);
  return { users, sessions, service };
};

const email = 'a@b.com';
const password = 'uma senha longa';

describe('AuthService', () => {
  it('não grava a senha nem o refresh token em texto', async () => {
    const { users, sessions, service } = build();
    await service.register(email, password, 'ip');

    const { refreshToken } = await service.login(email, password, 'ip');

    expect((await users.findByEmail(email))?.passwordHash).not.toContain(password);
    expect([...sessions.rows.values()].map((row) => row.hash)).not.toContain(refreshToken);
  });
});
