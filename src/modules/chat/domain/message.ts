export interface ChatMessage {
  /** Cresce na ordem de gravação; serve para o cliente descartar repetidas. */
  id: number;
  room: string;
  userId: string;
  nickname: string;
  text: string;
  sentAt: Date;
}
