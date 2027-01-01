import { Injectable, Logger, OnModuleDestroy } from '@nestjs/common';

import { Broadcast } from '../domain/broadcast.js';
import { IdentityProvider } from '../domain/identity.provider.js';
import { ChatMessage } from '../domain/message.js';
import { MessageRepository } from '../domain/message.repository.js';
import { ProfileRepository } from '../domain/profile.repository.js';
import { SendCounter } from '../domain/send.counter.js';

export interface ChatClient {
  send(event: string, data: unknown): void;
  close(code: number): void;
}

export abstract class ChatOptions {
  abstract readonly authTimeoutMs: number;
  abstract readonly recheckMs: number;
  /** De quanto em quanto tempo o gateway confere se o cliente ainda está lá. */
  abstract readonly heartbeatMs: number;
}

/** Códigos de fechamento do WebSocket. */
export const closeCodes = {
  goingAway: 1001,
  flood: 1008,
  tryLater: 1013,
  unauthorized: 4401,
  tooManyConnections: 4429,
};

const nicknamePattern = /^[a-z0-9_]{3,20}$/;
const roomPattern = /^[a-z0-9_-]{1,30}$/;
const maxRooms = 10;
const maxConnections = 5;
const historySize = 50;
const messageLimit = 10;
const messageWindowSeconds = 10;
const eventLimit = 30;
const eventWindowMs = 10_000;

export class Connection {
  userId?: string;
  token = '';
  nickname: string | null = null;
  closed = false;
  readonly rooms = new Set<string>();
  /** Mensagens que chegaram enquanto o histórico da sala era lido. */
  readonly pending = new Map<string, ChatMessage[]>();
  queue: Promise<void> = Promise.resolve();
  events: number[] = [];
  authTimer?: NodeJS.Timeout;
  recheckTimer?: NodeJS.Timeout;

  constructor(readonly client: ChatClient) {}
}

type Data = Record<string, unknown>;

const isObject = (value: unknown): value is Data =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

function parse(raw: string): { event: string; data: Data } | null {
  try {
    const value: unknown = JSON.parse(raw);
    if (!isObject(value)) return null;
    const { event, data } = value;
    return typeof event === 'string' && isObject(data) ? { event, data } : null;
  } catch {
    return null;
  }
}

const view = ({ id, room, nickname, text, sentAt }: ChatMessage) => ({
  id,
  room,
  nickname,
  text,
  sentAt: sentAt.toISOString(),
});

const error = ({ client }: Connection, code: string, detail: string) =>
  client.send('error', { code, detail });
const invalid = (connection: Connection) => error(connection, 'invalid', 'Pedido inválido');

/** Só as mensagens dos erros: o quadro e o token nunca vão para o log. */
const reason = (error: unknown): string =>
  error instanceof Error
    ? [error.message, error.cause && reason(error.cause)].filter(Boolean).join(': ')
    : String(error);

/** As regras e o protocolo do chat, sem saber o que é um WebSocket. */
@Injectable()
export class ChatService implements OnModuleDestroy {
  private readonly logger = new Logger(ChatService.name);
  private readonly connections = new Set<Connection>();
  private readonly members = new Map<string, Set<Connection>>();
  private readonly perUser = new Map<string, number>();

  constructor(
    private readonly identity: IdentityProvider,
    private readonly profiles: ProfileRepository,
    private readonly messages: MessageRepository,
    private readonly broadcast: Broadcast,
    private readonly sends: SendCounter,
    private readonly options: ChatOptions,
  ) {
    broadcast.subscribe(
      (message) => this.deliver(message),
      // O que se perde sem assinatura o cliente recupera no histórico, ao reconectar.
      () => this.closeAll(closeCodes.tryLater),
    );
  }

  connect(client: ChatClient): Connection {
    const connection = new Connection(client);
    this.connections.add(connection);
    if (!this.broadcast.ready()) {
      this.close(connection, closeCodes.tryLater);
      return connection;
    }
    connection.authTimer = setTimeout(
      () => this.close(connection, closeCodes.unauthorized),
      this.options.authTimeoutMs,
    );
    return connection;
  }

  /** Um quadro por vez em cada conexão, na ordem em que chegaram. */
  handle(connection: Connection, raw: string): Promise<void> {
    if (connection.closed) return Promise.resolve();

    // Antes da fila: uma enxurrada não acumula trabalho.
    const now = Date.now();
    connection.events = connection.events.filter((at) => at > now - eventWindowMs);
    if (connection.events.push(now) > eventLimit) {
      this.close(connection, closeCodes.flood);
      return Promise.resolve();
    }

    connection.queue = connection.queue
      .then(() => this.process(connection, raw))
      .catch((cause: unknown) => {
        this.warn('Pedido não atendido', cause);
        error(connection, 'unavailable', 'Indisponível; tente de novo');
      });
    return connection.queue;
  }

  disconnect(connection: Connection): void {
    if (!this.connections.delete(connection)) return;
    connection.closed = true;
    clearTimeout(connection.authTimer);
    clearInterval(connection.recheckTimer);
    for (const room of connection.rooms) this.leaveRoom(connection, room);

    const { userId } = connection;
    if (!userId) return;
    const left = (this.perUser.get(userId) ?? 1) - 1;
    if (left > 0) this.perUser.set(userId, left);
    else this.perUser.delete(userId);
  }

  closeAll(code: number): void {
    for (const connection of this.connections) this.close(connection, code);
  }

  onModuleDestroy(): void {
    this.closeAll(closeCodes.goingAway);
  }

  private warn(what: string, cause: unknown): void {
    this.logger.warn(`${what}: ${reason(cause)}`);
  }

  private close(connection: Connection, code: number): void {
    if (connection.closed) return;
    this.disconnect(connection);
    connection.client.close(code);
  }

  private async process(connection: Connection, raw: string): Promise<void> {
    if (connection.closed) return;
    const request = parse(raw);

    if (request?.event === 'auth') return this.authenticate(connection, request.data);
    if (!connection.userId) return this.close(connection, closeCodes.unauthorized);
    if (!request) return invalid(connection);

    const { event, data } = request;
    if (event === 'nickname') return this.claim(connection, connection.userId, data);
    if (!connection.nickname) {
      return error(connection, 'nickname_required', 'Escolha um apelido antes');
    }
    if (event === 'join') return this.join(connection, data);
    if (event === 'leave') return this.leave(connection, data);
    if (event === 'message') return this.say(connection, connection.userId, data);
    invalid(connection);
  }

  private async authenticate(connection: Connection, { token }: Data): Promise<void> {
    if (typeof token !== 'string' || token.length > 4096) {
      return this.close(connection, closeCodes.unauthorized);
    }
    // O quadro chegou a tempo: daqui em diante os limites são os da API e do banco.
    clearTimeout(connection.authTimer);
    let userId: string | null;
    try {
      userId = await this.identity.userId(token);
    } catch (cause) {
      this.warn('API de login', cause);
      return this.close(connection, closeCodes.tryLater);
    }
    if (connection.closed) return;
    if (!userId || (connection.userId && connection.userId !== userId)) {
      return this.close(connection, closeCodes.unauthorized);
    }

    let nickname: string | null;
    try {
      nickname = await this.profiles.find(userId);
    } catch (cause) {
      this.warn('Banco', cause);
      return this.close(connection, closeCodes.tryLater);
    }
    if (connection.closed) return;

    if (!connection.userId) {
      const open = this.perUser.get(userId) ?? 0;
      if (open >= maxConnections) return this.close(connection, closeCodes.tooManyConnections);
      this.perUser.set(userId, open + 1);
      connection.userId = userId;
      connection.recheckTimer = setInterval(
        () => void this.recheck(connection),
        this.options.recheckMs,
      );
    }
    connection.token = token;
    connection.nickname = nickname;
    connection.client.send('ready', { nickname });
  }

  /** A sessão pode ter sido encerrada na API de login. */
  private async recheck(connection: Connection): Promise<void> {
    const { token } = connection;
    let code: number | undefined;
    try {
      if ((await this.identity.userId(token)) !== connection.userId) code = closeCodes.unauthorized;
    } catch (cause) {
      this.warn('API de login', cause);
      code = closeCodes.tryLater;
    }
    // Um token novo pode ter chegado durante a conferência: a resposta é do antigo.
    if (code && token === connection.token) this.close(connection, code);
  }

  private async claim(connection: Connection, userId: string, { nickname }: Data): Promise<void> {
    const fixed = () => error(connection, 'nickname_fixed', 'O apelido não pode ser trocado');
    if (connection.nickname) return fixed();
    if (typeof nickname !== 'string' || !nicknamePattern.test(nickname)) return invalid(connection);

    const result = await this.profiles.claim(userId, nickname);
    if (result === 'taken') return error(connection, 'nickname_taken', 'Apelido em uso');
    if (result === 'already') {
      connection.nickname = await this.profiles.find(userId);
      return fixed();
    }
    connection.nickname = nickname;
    connection.client.send('ready', { nickname });
  }

  private async join(connection: Connection, { room }: Data): Promise<void> {
    if (typeof room !== 'string' || !roomPattern.test(room)) return invalid(connection);
    if (!connection.rooms.has(room) && connection.rooms.size >= maxRooms) {
      return error(connection, 'too_many_rooms', `No máximo ${maxRooms} salas`);
    }

    const wasMember = connection.rooms.has(room);
    // Entra antes de ler o histórico: o que chegar no meio fica guardado.
    const pending: ChatMessage[] = [];
    connection.pending.set(room, pending);
    connection.rooms.add(room);
    const members = this.members.get(room) ?? new Set();
    this.members.set(room, members.add(connection));

    let history: ChatMessage[];
    try {
      history = await this.messages.last(room, historySize);
    } catch (cause) {
      if (wasMember) {
        connection.pending.delete(room);
        for (const message of pending) connection.client.send('message', view(message));
      } else {
        this.leaveRoom(connection, room);
      }
      throw cause;
    }
    connection.pending.delete(room);
    if (connection.closed) return;

    connection.client.send('history', { room, messages: history.map(view) });
    const sent = new Set(history.map(({ id }) => id));
    for (const message of pending) {
      if (!sent.has(message.id)) connection.client.send('message', view(message));
    }
  }

  private leave(connection: Connection, { room }: Data): void {
    if (typeof room !== 'string' || !roomPattern.test(room)) return invalid(connection);
    this.leaveRoom(connection, room);
    connection.client.send('left', { room });
  }

  private leaveRoom(connection: Connection, room: string): void {
    connection.rooms.delete(room);
    connection.pending.delete(room);
    const members = this.members.get(room);
    members?.delete(connection);
    if (members?.size === 0) this.members.delete(room);
  }

  private async say(connection: Connection, userId: string, { room, text }: Data): Promise<void> {
    if (typeof room !== 'string' || typeof text !== 'string') return invalid(connection);
    const trimmed = text.trim();
    if (!trimmed || trimmed.length > 1000) return invalid(connection);
    if (!connection.rooms.has(room)) {
      return error(connection, 'not_in_room', 'Entre na sala antes');
    }
    if ((await this.sends.hit(userId, messageWindowSeconds)) > messageLimit) {
      return error(connection, 'rate_limited', 'Muitas mensagens; aguarde');
    }

    const message = await this.messages.add({
      room,
      userId,
      nickname: connection.nickname!,
      text: trimmed,
      sentAt: new Date(),
    });
    await this.broadcast.publish(message);
  }

  private deliver(message: ChatMessage): void {
    for (const connection of this.members.get(message.room) ?? []) {
      const pending = connection.pending.get(message.room);
      if (pending) pending.push(message);
      else connection.client.send('message', view(message));
    }
  }
}
