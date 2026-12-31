import { OnGatewayConnection, OnGatewayDisconnect, WebSocketGateway } from '@nestjs/websockets';
import WebSocket from 'ws';

import { ChatOptions, ChatService, Connection } from '../application/chat.service.js';

/** Quem não lê o que recebe é derrubado: o resto ficaria na memória. */
const maxBufferedBytes = 1024 * 1024;

/** Só liga o socket ao serviço. */
@WebSocketGateway({ path: '/ws', maxPayload: 8192 })
export class ChatGateway implements OnGatewayConnection, OnGatewayDisconnect {
  private readonly connections = new WeakMap<WebSocket, Connection>();

  constructor(
    private readonly chat: ChatService,
    private readonly options: ChatOptions,
  ) {}

  handleConnection(socket: WebSocket): void {
    // Sem ouvinte, um quadro grande demais derrubaria o processo.
    socket.on('error', () => undefined);
    const connection = this.chat.connect({
      send: (event, data) => {
        if (socket.readyState !== WebSocket.OPEN) return;
        if (socket.bufferedAmount > maxBufferedBytes) return socket.terminate();
        socket.send(JSON.stringify({ event, data }));
      },
      close: (code) => socket.close(code),
    });
    this.connections.set(socket, connection);
    this.heartbeat(socket);
    socket.on('message', (raw, isBinary) => {
      // Binário não faz parte do protocolo: vai como quadro inválido.
      void this.chat.handle(connection, isBinary ? '' : (raw as Buffer).toString());
    });
  }

  /** Um cliente que some sem avisar continuaria ocupando as vagas do usuário. */
  private heartbeat(socket: WebSocket): void {
    let alive = true;
    socket.on('pong', () => (alive = true));
    const timer = setInterval(() => {
      if (!alive) return socket.terminate();
      alive = false;
      if (socket.readyState === WebSocket.OPEN) socket.ping();
    }, this.options.heartbeatMs);
    socket.on('close', () => clearInterval(timer));
  }

  handleDisconnect(socket: WebSocket): void {
    const connection = this.connections.get(socket);
    if (connection) this.chat.disconnect(connection);
  }
}
