import { randomInt, randomUUID } from 'node:crypto';

import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';

import { AttemptCounter } from '../domain/attempt.counter.js';
import { ChallengeStore } from '../domain/challenge.store.js';
import { DeviceStore } from '../domain/device.store.js';
import { Mailer } from '../domain/mailer.js';
import { User } from '../domain/user.js';
import { UserRepository } from '../domain/user.repository.js';
import { EmailService } from './email.service.js';
import { limit } from './limit.js';
import { hashPassword, verifyPassword } from './password.js';
import { newSecret, sha256 } from './secrets.js';
import { Origin, SessionService, Tokens } from './session.service.js';

const codeTtlSeconds = 10 * 60;
const deviceTtlSeconds = 90 * 24 * 60 * 60;
const invalidCredentials = () => new UnauthorizedException('Credenciais inválidas');
const invalidCode = () => new BadRequestException('Código inválido ou expirado');
// Com o id do desafio, o mesmo código não repete o hash.
const codeHash = (challengeId: string, code: string) => sha256(`${challengeId}:${code}`);

@Injectable()
export class AuthService {
  // Para e-mail inexistente custar o mesmo que senha errada.
  private readonly dummyHash = hashPassword(randomUUID());

  constructor(
    private readonly users: UserRepository,
    private readonly sessions: SessionService,
    private readonly attempts: AttemptCounter,
    private readonly emails: EmailService,
    private readonly devices: DeviceStore,
    private readonly challenges: ChallengeStore,
    private readonly mailer: Mailer,
  ) {}

  /** A resposta é a mesma quando o e-mail já existe. */
  async register(email: string, password: string, ip: string): Promise<void> {
    await limit(this.attempts, `register:${ip}`);
    const passwordHash = await hashPassword(password);
    const user = { id: randomUUID(), email, passwordHash, emailConfirmed: false };
    if (await this.users.insert(user)) await this.emails.sendConfirmation(user);
    else await this.emails.warnAlreadyRegistered(email);
  }

  /** Em dispositivo desconhecido não abre sessão: envia um código. */
  async login(
    email: string,
    password: string,
    ip: string,
    userAgent: string,
    deviceToken?: string,
  ): Promise<Tokens | { challengeId: string }> {
    // Conta antes de conferir: tentativas simultâneas não escapam do limite.
    const key = `login:${email}:${ip}`;
    await limit(this.attempts, key);

    const user = await this.users.findByEmail(email);
    const valid = await verifyPassword(password, user?.passwordHash ?? (await this.dummyHash));
    if (!user || !valid) throw invalidCredentials();

    await this.attempts.reset(key);
    // Só depois de conferir a senha: sem ela não se sabe o estado da conta.
    if (!user.emailConfirmed) throw new ForbiddenException('Confirme o e-mail antes de entrar');

    if (deviceToken) {
      const deviceHash = sha256(deviceToken);
      if (await this.devices.touch(user.id, deviceHash, deviceTtlSeconds)) {
        return this.open(user, { userAgent, ip, deviceHash });
      }
    }
    return this.challenge(user, ip);
  }

  async verifyDevice(
    challengeId: string,
    code: string,
    ip: string,
    userAgent: string,
  ): Promise<Tokens & { deviceToken: string }> {
    const challenge = await this.challenges.answer(challengeId, codeHash(challengeId, code));
    if (!challenge) throw invalidCode();
    const user = await this.users.findById(challenge.userId);
    // A senha mudou depois do login que pediu o código.
    if (user?.passwordHash !== challenge.passwordHash) throw invalidCode();

    const deviceToken = newSecret();
    const deviceHash = sha256(deviceToken);
    await this.devices.remember(user.id, deviceHash, deviceTtlSeconds);
    const tokens = await this.open(user, { userAgent, ip, deviceHash });
    return { ...tokens, deviceToken };
  }

  async profile(userId: string): Promise<{ id: string; email: string }> {
    const user = await this.users.findById(userId);
    if (!user) throw new UnauthorizedException('Sessão inválida');

    return { id: user.id, email: user.email };
  }

  private async challenge(user: User, ip: string): Promise<{ challengeId: string }> {
    await limit(this.attempts, `code:${ip}`);
    await limit(this.attempts, `code-user:${user.id}`);

    const challengeId = randomUUID();
    const code = String(randomInt(1_000_000)).padStart(6, '0');
    await this.challenges.create(
      challengeId,
      { userId: user.id, passwordHash: user.passwordHash },
      codeHash(challengeId, code),
      codeTtlSeconds,
    );
    await this.mailer.send({ to: user.email, kind: 'device-code', code });
    return { challengeId };
  }

  private async open(user: User, origin: Origin): Promise<Tokens> {
    const tokens = await this.sessions.start(user.id, origin);
    // Um reset pode ter trocado a senha enquanto ela era conferida: a sessão não vale.
    if ((await this.users.findById(user.id))?.passwordHash !== user.passwordHash) {
      await this.sessions.revokeAll(user.id);
      throw invalidCredentials();
    }
    return tokens;
  }
}
