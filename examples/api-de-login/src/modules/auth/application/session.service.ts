import { randomUUID } from 'node:crypto';

import { Injectable, NotFoundException, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';

import { DeviceStore } from '../domain/device.store.js';
import { Session, SessionStore } from '../domain/session.store.js';
import { newSecret, sha256 } from './secrets.js';

export interface Tokens {
  accessToken: string;
  refreshToken: string;
  expiresIn: number;
}

export interface Identity {
  userId: string;
  sessionId: string;
}

/** De onde a sessão veio. */
export type Origin = Pick<Session, 'userAgent' | 'ip' | 'deviceHash'>;

export const accessTtlSeconds = 900;
const idleSeconds = 30 * 24 * 60 * 60;
const maxSeconds = 90 * 24 * 60 * 60;
const invalidSession = () => new UnauthorizedException('Sessão inválida');
const newRefreshToken = (sessionId: string) => `${sessionId}.${newSecret()}`;

@Injectable()
export class SessionService {
  constructor(
    private readonly sessions: SessionStore,
    private readonly jwt: JwtService,
    private readonly devices: DeviceStore,
  ) {}

  async start(userId: string, { userAgent, ip, deviceHash }: Origin): Promise<Tokens> {
    const now = Date.now();
    const session = {
      id: randomUUID(),
      userId,
      createdAt: now,
      lastUsedAt: now,
      // O cabeçalho é do cliente: guarda só o começo.
      userAgent: userAgent.slice(0, 256),
      ip,
      deviceHash,
    };
    const refreshToken = newRefreshToken(session.id);
    await this.sessions.create(session, sha256(refreshToken), idleSeconds);
    return this.tokens(userId, session.id, refreshToken);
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

  /** Sai e mantém o dispositivo conhecido. */
  logout(sessionId: string): Promise<void> {
    return this.sessions.delete(sessionId);
  }

  list(userId: string): Promise<Session[]> {
    return this.sessions.listByUser(userId);
  }

  /** Encerra uma sessão do próprio usuário e esquece o dispositivo dela. */
  async revoke(userId: string, sessionId: string): Promise<void> {
    const session = await this.sessions.find(sessionId);
    // A dos outros responde igual à inexistente.
    if (session?.userId !== userId) throw new NotFoundException('Sessão não encontrada');

    await this.sessions.delete(sessionId);
    await this.devices.forget(userId, session.deviceHash);
  }

  async revokeAll(userId: string): Promise<void> {
    await this.sessions.deleteByUser(userId);
    await this.devices.forgetAll(userId);
  }

  private async tokens(userId: string, sessionId: string, refreshToken: string): Promise<Tokens> {
    const accessToken = await this.jwt.signAsync({ sub: userId, sid: sessionId });
    return { accessToken, refreshToken, expiresIn: accessTtlSeconds };
  }
}
