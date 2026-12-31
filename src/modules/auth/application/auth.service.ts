import { createHash, randomBytes, randomUUID } from 'node:crypto';

import { HttpException, HttpStatus, Injectable, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';

import { AttemptCounter } from '../domain/attempt.counter.js';
import { SessionStore } from '../domain/session.store.js';
import { UserRepository } from '../domain/user.repository.js';
import { hashPassword, verifyPassword } from './password.js';

export interface Tokens {
  accessToken: string;
  refreshToken: string;
  expiresIn: number;
}

export interface Identity {
  userId: string;
  sessionId: string;
}

export const accessTtlSeconds = 900;
const invalidSession = () => new UnauthorizedException('Sessão inválida');
const idleSeconds = 30 * 24 * 60 * 60;
const maxSeconds = 90 * 24 * 60 * 60;
const attemptLimit = 5;
const attemptWindowSeconds = 15 * 60;

const sha256 = (value: string) => createHash('sha256').update(value).digest('base64url');
const newRefreshToken = (sessionId: string) =>
  `${sessionId}.${randomBytes(32).toString('base64url')}`;

@Injectable()
export class AuthService {
  // Para e-mail inexistente custar o mesmo que senha errada.
  private readonly dummyHash = hashPassword(randomUUID());

  constructor(
    private readonly users: UserRepository,
    private readonly sessions: SessionStore,
    private readonly attempts: AttemptCounter,
    private readonly jwt: JwtService,
  ) {}

  /** A resposta é a mesma quando o e-mail já existe. */
  async register(email: string, password: string, ip: string): Promise<void> {
    await this.limit(`register:${ip}`);
    const passwordHash = await hashPassword(password);
    await this.users.insert({ id: randomUUID(), email, passwordHash, emailConfirmed: false });
  }

  async login(email: string, password: string, ip: string): Promise<Tokens> {
    // Conta antes de conferir: tentativas simultâneas não escapam do limite.
    const key = `login:${email}:${ip}`;
    await this.limit(key);

    const user = await this.users.findByEmail(email);
    const valid = await verifyPassword(password, user?.passwordHash ?? (await this.dummyHash));
    if (!user || !valid) throw new UnauthorizedException('Credenciais inválidas');

    await this.attempts.reset(key);
    return this.startSession(user.id);
  }

  /** Troca o refresh token. Reusar um antigo encerra a sessão. */
  async refresh(refreshToken: string): Promise<Tokens> {
    const [sessionId = ''] = refreshToken.split('.');
    const session = await this.sessions.find(sessionId);
    if (!session) throw invalidSession();

    // O menor entre o prazo sem uso e o que falta para os 90 dias.
    const age = Math.floor((Date.now() - session.createdAt) / 1000);
    const ttl = Math.min(idleSeconds, maxSeconds - age);
    if (ttl <= 0) {
      await this.sessions.delete(sessionId);
      throw invalidSession();
    }

    const next = newRefreshToken(sessionId);
    if (!(await this.sessions.rotate(sessionId, sha256(refreshToken), sha256(next), ttl))) {
      throw invalidSession();
    }
    return this.tokens(session.userId, sessionId, next);
  }

  logout(sessionId: string): Promise<void> {
    return this.sessions.delete(sessionId);
  }

  /** Confere o access token e se a sessão dele ainda existe. */
  async authenticate(accessToken: string): Promise<Identity> {
    const { sub, sid } = await this.jwt
      .verifyAsync<{ sub: string; sid: string }>(accessToken)
      .catch(() => {
        throw invalidSession();
      });
    const session = await this.sessions.find(sid);
    if (!session || session.userId !== sub) throw invalidSession();

    return { userId: sub, sessionId: sid };
  }

  async profile(userId: string): Promise<{ id: string; email: string }> {
    const user = await this.users.findById(userId);
    if (!user) throw invalidSession();

    return { id: user.id, email: user.email };
  }

  private async startSession(userId: string): Promise<Tokens> {
    const session = { id: randomUUID(), userId, createdAt: Date.now() };
    const refreshToken = newRefreshToken(session.id);
    await this.sessions.create(session, sha256(refreshToken), idleSeconds);
    return this.tokens(userId, session.id, refreshToken);
  }

  private async tokens(userId: string, sessionId: string, refreshToken: string): Promise<Tokens> {
    const accessToken = await this.jwt.signAsync({ sub: userId, sid: sessionId });
    return { accessToken, refreshToken, expiresIn: accessTtlSeconds };
  }

  private async limit(key: string): Promise<void> {
    if ((await this.attempts.hit(key, attemptWindowSeconds)) > attemptLimit) {
      throw new HttpException('Muitas tentativas; tente mais tarde', HttpStatus.TOO_MANY_REQUESTS);
    }
  }
}
