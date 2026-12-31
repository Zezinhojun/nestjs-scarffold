import {
  Body,
  Controller,
  Headers,
  HttpCode,
  Ip,
  Post,
  Req,
  UnauthorizedException,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOkResponse, ApiUnauthorizedResponse } from '@nestjs/swagger';

import { AuthService } from '../application/auth.service.js';
import { EmailService } from '../application/email.service.js';
import { SessionService } from '../application/session.service.js';
import {
  ChallengeResponseDto,
  ConfirmEmailDto,
  EmailDto,
  LoginDto,
  RefreshDto,
  RegisterDto,
  ResetPasswordDto,
  TokensResponseDto,
  VerifiedResponseDto,
  VerifyDeviceDto,
} from './auth.dto.js';
import type { AuthenticatedRequest } from './auth.guard.js';
import { AuthGuard } from './auth.guard.js';

@Controller('auth')
export class AuthController {
  constructor(
    private readonly auth: AuthService,
    private readonly emails: EmailService,
    private readonly sessions: SessionService,
  ) {}

  @Post('register')
  @HttpCode(202)
  register(@Body() { email, password }: RegisterDto, @Ip() ip: string): Promise<void> {
    return this.auth.register(email, password, ip);
  }

  @Post('confirm-email')
  @HttpCode(204)
  confirmEmail(@Body() { token, password }: ConfirmEmailDto): Promise<void> {
    return this.emails.confirm(token, password);
  }

  @Post('resend-confirmation')
  @HttpCode(202)
  resendConfirmation(@Body() { email }: EmailDto, @Ip() ip: string): Promise<void> {
    return this.emails.resendConfirmation(email, ip);
  }

  @Post('forgot-password')
  @HttpCode(202)
  forgotPassword(@Body() { email }: EmailDto, @Ip() ip: string): Promise<void> {
    return this.emails.forgotPassword(email, ip);
  }

  @Post('reset-password')
  @HttpCode(204)
  resetPassword(@Body() { token, password }: ResetPasswordDto): Promise<void> {
    return this.emails.resetPassword(token, password);
  }

  @Post('login')
  @HttpCode(200)
  @ApiOkResponse({ type: TokensResponseDto })
  @ApiUnauthorizedResponse({
    type: ChallengeResponseDto,
    description: 'Credenciais inválidas; em dispositivo novo vem com `challengeId`',
  })
  async login(
    @Body() { email, password, deviceToken }: LoginDto,
    @Ip() ip: string,
    @Headers('user-agent') userAgent = '',
  ): Promise<TokensResponseDto> {
    const result = await this.auth.login(email, password, ip, userAgent, deviceToken);
    if ('challengeId' in result) {
      throw new UnauthorizedException({
        message: 'Confirme o dispositivo com o código enviado por e-mail',
        challengeId: result.challengeId,
      });
    }
    return result;
  }

  @Post('verify-device')
  @HttpCode(200)
  verifyDevice(
    @Body() { challengeId, code }: VerifyDeviceDto,
    @Ip() ip: string,
    @Headers('user-agent') userAgent = '',
  ): Promise<VerifiedResponseDto> {
    return this.auth.verifyDevice(challengeId, code, ip, userAgent);
  }

  @Post('refresh')
  @HttpCode(200)
  refresh(@Body() { refreshToken }: RefreshDto): Promise<TokensResponseDto> {
    return this.sessions.refresh(refreshToken);
  }

  @Post('logout')
  @HttpCode(204)
  @ApiBearerAuth()
  @UseGuards(AuthGuard)
  logout(@Req() { auth }: AuthenticatedRequest): Promise<void> {
    return this.sessions.logout(auth.sessionId);
  }
}
