import { Body, Controller, HttpCode, Ip, Post } from '@nestjs/common';

import { AuthService } from '../application/auth.service.js';
import { LoginDto, RegisterDto, TokensResponseDto } from './auth.dto.js';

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
}
