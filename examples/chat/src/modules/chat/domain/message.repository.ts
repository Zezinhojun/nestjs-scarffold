import { ChatMessage } from './message.js';

export abstract class MessageRepository {
  abstract add(message: Omit<ChatMessage, 'id'>): Promise<ChatMessage>;
  /** As últimas da sala, da mais antiga para a mais nova. */
  abstract last(room: string, count: number): Promise<ChatMessage[]>;
}
