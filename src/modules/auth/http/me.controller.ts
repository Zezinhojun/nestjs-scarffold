import { Controller, Get, Req, UseGuards } from '@nestjs/common';
import { ApiBearerAuth } from '@nestjs/swagger';

import { AuthService } from '../application/auth.service.js';
import { MeResponseDto } from './auth.dto.js';
import type { AuthenticatedRequest } from './auth.guard.js';
import { AuthGuard } from './auth.guard.js';

@Controller('me')
@ApiBearerAuth()
@UseGuards(AuthGuard)
export class MeController {
  constructor(private readonly auth: AuthService) {}

  @Get()
  me(@Req() { auth }: AuthenticatedRequest): Promise<MeResponseDto> {
    return this.auth.profile(auth.userId);
  }
}
