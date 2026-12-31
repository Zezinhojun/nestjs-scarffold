import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { TypeOrmModule } from '@nestjs/typeorm';

import { AuthService } from './application/auth.service.js';
import { EmailService } from './application/email.service.js';
import { accessTtlSeconds, SessionService } from './application/session.service.js';
import { AttemptCounter } from './domain/attempt.counter.js';
import { ChallengeStore } from './domain/challenge.store.js';
import { DeviceStore } from './domain/device.store.js';
import { Mailer } from './domain/mailer.js';
import { SessionStore } from './domain/session.store.js';
import { TokenStore } from './domain/token.store.js';
import { UserRepository } from './domain/user.repository.js';
import { AuthController } from './http/auth.controller.js';
import { AuthGuard } from './http/auth.guard.js';
import { MeController } from './http/me.controller.js';
import { SessionsController } from './http/sessions.controller.js';
import { AuthConfig, validateAuthConfig } from './infrastructure/auth.config.js';
import { DevMailer } from './infrastructure/dev.mailer.js';
import { RedisConnection } from './infrastructure/redis/redis.connection.js';
import { RedisAttemptCounter } from './infrastructure/redis/redis-attempt.counter.js';
import { RedisChallengeStore } from './infrastructure/redis/redis-challenge.store.js';
import { RedisDeviceStore } from './infrastructure/redis/redis-device.store.js';
import { RedisSessionStore } from './infrastructure/redis/redis-session.store.js';
import { RedisTokenStore } from './infrastructure/redis/redis-token.store.js';
import { TypeOrmUserRepository } from './infrastructure/typeorm/typeorm-user.repository.js';
import { UserModel } from './infrastructure/typeorm/user.model.js';

@Module({
  imports: [TypeOrmModule.forFeature([UserModel])],
  controllers: [AuthController, MeController, SessionsController],
  providers: [
    {
      provide: AuthConfig,
      inject: [ConfigService],
      useFactory: (config: ConfigService) =>
        validateAuthConfig({
          DB_TYPE: config.get<string>('DB_TYPE'),
          JWT_SECRET: config.get<string>('JWT_SECRET'),
          REDIS_URL: config.get<string>('REDIS_URL'),
        }),
    },
    {
      provide: RedisConnection,
      inject: [AuthConfig],
      useFactory: (config: AuthConfig) => RedisConnection.open(config.REDIS_URL),
    },
    {
      provide: JwtService,
      inject: [AuthConfig],
      useFactory: (config: AuthConfig) =>
        new JwtService({
          secret: config.JWT_SECRET,
          signOptions: { algorithm: 'HS256', expiresIn: accessTtlSeconds },
          verifyOptions: { algorithms: ['HS256'] },
        }),
    },
    { provide: UserRepository, useClass: TypeOrmUserRepository },
    { provide: SessionStore, useClass: RedisSessionStore },
    { provide: AttemptCounter, useClass: RedisAttemptCounter },
    { provide: TokenStore, useClass: RedisTokenStore },
    { provide: Mailer, useClass: DevMailer },
    { provide: DeviceStore, useClass: RedisDeviceStore },
    { provide: ChallengeStore, useClass: RedisChallengeStore },
    AuthService,
    SessionService,
    EmailService,
    AuthGuard,
  ],
})
export class AuthModule {}
