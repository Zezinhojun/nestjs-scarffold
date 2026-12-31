import { BadRequestException, Injectable } from '@nestjs/common';

import { AttemptCounter } from '../domain/attempt.counter.js';
import { DeviceStore } from '../domain/device.store.js';
import { Mailer } from '../domain/mailer.js';
import { SessionStore } from '../domain/session.store.js';
import { TokenStore } from '../domain/token.store.js';
import { User } from '../domain/user.js';
import { UserRepository } from '../domain/user.repository.js';
import { limit } from './limit.js';
import { hashPassword, verifyPassword } from './password.js';
import { newSecret, sha256 } from './secrets.js';

const confirmTtlSeconds = 24 * 60 * 60;
const resetTtlSeconds = 30 * 60;
const invalidToken = () => new BadRequestException('Token inválido ou expirado');

/** Tudo o que depende de provar a posse do e-mail. */
@Injectable()
export class EmailService {
  constructor(
    private readonly users: UserRepository,
    private readonly sessions: SessionStore,
    private readonly tokens: TokenStore,
    private readonly mailer: Mailer,
    private readonly attempts: AttemptCounter,
    private readonly devices: DeviceStore,
  ) {}

  async sendConfirmation({ id, email }: Pick<User, 'id' | 'email'>): Promise<void> {
    const token = newSecret();
    await this.tokens.issue('confirm', id, sha256(token), confirmTtlSeconds);
    await this.mailer.send({ to: email, kind: 'confirm', token });
  }

  warnAlreadyRegistered(email: string): Promise<void> {
    return this.mailer.send({ to: email, kind: 'already-registered' });
  }

  /** Exige a senha do cadastro: ter o e-mail não basta para ativar a conta de outro. */
  async confirm(token: string, password: string): Promise<void> {
    const hash = sha256(token);
    const userId = await this.tokens.find('confirm', hash);
    if (!userId) throw invalidToken();
    // Cinco senhas por token, pela vida toda dele.
    if ((await this.attempts.hit(`confirm:${hash}`, confirmTtlSeconds)) > 5) throw invalidToken();

    const user = await this.users.findById(userId);
    if (!user || !(await verifyPassword(password, user.passwordHash))) throw invalidToken();
    if (!(await this.tokens.consume('confirm', hash))) throw invalidToken();

    await this.users.confirmEmail(userId);
  }

  async resendConfirmation(email: string, ip: string): Promise<void> {
    await limit(this.attempts, `resend:${ip}`);
    const user = await this.users.findByEmail(email);
    if (user && !user.emailConfirmed) await this.sendConfirmation(user);
  }

  async forgotPassword(email: string, ip: string): Promise<void> {
    await limit(this.attempts, `forgot:${ip}`);
    const user = await this.users.findByEmail(email);
    if (!user) return;

    const token = newSecret();
    await this.tokens.issue('reset', user.id, sha256(token), resetTtlSeconds);
    await this.mailer.send({ to: user.email, kind: 'reset', token });
  }

  async resetPassword(token: string, password: string): Promise<void> {
    const hash = sha256(token);
    // Confere antes de calcular o argon2: token inventado não custa memória.
    if (!(await this.tokens.find('reset', hash))) throw invalidToken();
    const passwordHash = await hashPassword(password);
    const userId = await this.tokens.consume('reset', hash);
    if (!userId) throw invalidToken();

    await this.users.setPassword(userId, passwordHash);
    await this.sessions.deleteByUser(userId);
    await this.devices.forgetAll(userId);
  }
}
