import { Body, Controller, HttpCode, Ip, Post, Req, UseGuards } from '@nestjs/common';
import { ApiBearerAuth } from '@nestjs/swagger';

import { AuthService } from '../application/auth.service.js';
import { LoginDto, RefreshDto, RegisterDto, TokensResponseDto } from './auth.dto.js';
import type { AuthenticatedRequest } from './auth.guard.js';
import { AuthGuard } from './auth.guard.js';

@Controller('auth')
export class AuthController {
  constructor(private readonly auth: AuthService) {}

  @Post('register')
  @HttpCode(202)
  register(@Body() { email, password }: RegisterDto, @Ip() ip: string): Promise<void> {
    return this.auth.register(email, password, ip);
  }

  @Post('login')
  @HttpCode(200)
  login(@Body() { email, password }: LoginDto, @Ip() ip: string): Promise<TokensResponseDto> {
    return this.auth.login(email, password, ip);
  }

  @Post('refresh')
  @HttpCode(200)
  refresh(@Body() { refreshToken }: RefreshDto): Promise<TokensResponseDto> {
    return this.auth.refresh(refreshToken);
  }

  @Post('logout')
  @HttpCode(204)
  @ApiBearerAuth()
  @UseGuards(AuthGuard)
  logout(@Req() { auth }: AuthenticatedRequest): Promise<void> {
    return this.auth.logout(auth.sessionId);
  }
}
