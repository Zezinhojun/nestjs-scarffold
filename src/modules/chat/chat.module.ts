import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { TypeOrmModule } from '@nestjs/typeorm';

import { ChatOptions, ChatService } from './application/chat.service.js';
import { Broadcast } from './domain/broadcast.js';
import { IdentityProvider } from './domain/identity.provider.js';
import { MessageRepository } from './domain/message.repository.js';
import { ProfileRepository } from './domain/profile.repository.js';
import { SendCounter } from './domain/send.counter.js';
import { ChatConfig, validateChatConfig } from './infrastructure/chat.config.js';
import { HttpIdentityProvider } from './infrastructure/http-identity.provider.js';
import { RedisConnection } from './infrastructure/redis/redis.connection.js';
import { RedisBroadcast } from './infrastructure/redis/redis-broadcast.js';
import { RedisSendCounter } from './infrastructure/redis/redis-send.counter.js';
import { MessageModel } from './infrastructure/typeorm/message.model.js';
import { ProfileModel } from './infrastructure/typeorm/profile.model.js';
import { TypeOrmMessageRepository } from './infrastructure/typeorm/typeorm-message.repository.js';
import { TypeOrmProfileRepository } from './infrastructure/typeorm/typeorm-profile.repository.js';
import { ChatGateway } from './ws/chat.gateway.js';

@Module({
  imports: [TypeOrmModule.forFeature([ProfileModel, MessageModel])],
  providers: [
    {
      provide: ChatConfig,
      inject: [ConfigService],
      useFactory: (config: ConfigService) =>
        validateChatConfig({
          DB_TYPE: config.get<string>('DB_TYPE'),
          REDIS_URL: config.get<string>('REDIS_URL'),
          AUTH_URL: config.get<string>('AUTH_URL'),
        }),
    },
    {
      provide: RedisConnection,
      inject: [ChatConfig],
      useFactory: (config: ChatConfig) => RedisConnection.open(config.REDIS_URL),
    },
    {
      provide: Broadcast,
      inject: [ChatConfig, RedisConnection],
      useFactory: (config: ChatConfig, redis: RedisConnection) =>
        RedisBroadcast.open(config.REDIS_URL, redis),
    },
    {
      provide: IdentityProvider,
      inject: [ChatConfig],
      useFactory: (config: ChatConfig) => new HttpIdentityProvider(config.AUTH_URL),
    },
    {
      provide: ChatOptions,
      useValue: { authTimeoutMs: 5000, recheckMs: 60_000, heartbeatMs: 30_000 },
    },
    { provide: ProfileRepository, useClass: TypeOrmProfileRepository },
    { provide: MessageRepository, useClass: TypeOrmMessageRepository },
    { provide: SendCounter, useClass: RedisSendCounter },
    ChatService,
    ChatGateway,
  ],
})
export class ChatModule {}
