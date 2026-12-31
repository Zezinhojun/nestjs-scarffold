import { Controller, Delete, Get, HttpCode, Param, Req, UseGuards } from '@nestjs/common';
import { ApiBearerAuth } from '@nestjs/swagger';

import { SessionService } from '../application/session.service.js';
import { SessionResponseDto } from './auth.dto.js';
import type { AuthenticatedRequest } from './auth.guard.js';
import { AuthGuard } from './auth.guard.js';

@Controller('auth/sessions')
@ApiBearerAuth()
@UseGuards(AuthGuard)
export class SessionsController {
  constructor(private readonly sessions: SessionService) {}

  @Get()
  async list(@Req() { auth }: AuthenticatedRequest): Promise<SessionResponseDto[]> {
    const sessions = await this.sessions.list(auth.userId);
    // Campo a campo: o hash do dispositivo não sai.
    return sessions.map(({ id, createdAt, lastUsedAt, userAgent, ip }) => ({
      id,
      createdAt: new Date(createdAt).toISOString(),
      lastUsedAt: new Date(lastUsedAt).toISOString(),
      userAgent,
      ip,
      current: id === auth.sessionId,
    }));
  }

  @Delete(':id')
  @HttpCode(204)
  revoke(@Req() { auth }: AuthenticatedRequest, @Param('id') id: string): Promise<void> {
    return this.sessions.revoke(auth.userId, id);
  }

  @Delete()
  @HttpCode(204)
  revokeAll(@Req() { auth }: AuthenticatedRequest): Promise<void> {
    return this.sessions.revokeAll(auth.userId);
  }
}
