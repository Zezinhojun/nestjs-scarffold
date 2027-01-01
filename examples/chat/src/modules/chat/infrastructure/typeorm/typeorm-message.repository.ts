import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';

import { ChatMessage } from '../../domain/message.js';
import { MessageRepository } from '../../domain/message.repository.js';
import { MessageModel } from './message.model.js';

const toMessage = ({ id, room, userId, nickname, text, sentAt }: MessageModel): ChatMessage => ({
  id,
  room,
  userId,
  nickname,
  text,
  sentAt,
});

@Injectable()
export class TypeOrmMessageRepository implements MessageRepository {
  constructor(
    @InjectRepository(MessageModel) private readonly messages: Repository<MessageModel>,
  ) {}

  async add(message: Omit<ChatMessage, 'id'>): Promise<ChatMessage> {
    return toMessage(await this.messages.save({ ...message }));
  }

  async last(room: string, count: number): Promise<ChatMessage[]> {
    const models = await this.messages.find({
      where: { room },
      order: { id: 'DESC' },
      take: count,
    });
    return models.reverse().map(toMessage);
  }
}
