import { ChatMessage } from './message.js';

/** Repassa mensagens a todas as instâncias, inclusive a de origem. */
export abstract class Broadcast {
  /** Falso enquanto esta instância não estiver recebendo. */
  abstract ready(): boolean;
  abstract publish(message: ChatMessage): Promise<void>;
  /** `onLost`: parou de receber; o que for publicado agora se perde para esta instância. */
  abstract subscribe(onMessage: (message: ChatMessage) => void, onLost: () => void): void;
}
