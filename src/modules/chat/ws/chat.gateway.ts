import { OnGatewayConnection, OnGatewayDisconnect, WebSocketGateway } from '@nestjs/websockets';
import WebSocket from 'ws';

import { ChatService, Connection } from '../application/chat.service.js';

/** Quem não lê o que recebe é derrubado: o resto ficaria na memória. */
const maxBufferedBytes = 1024 * 1024;

/** Só liga o socket ao serviço. */
@WebSocketGateway({ path: '/ws', maxPayload: 8192 })
export class ChatGateway implements OnGatewayConnection, OnGatewayDisconnect {
  private readonly connections = new WeakMap<WebSocket, Connection>();

  constructor(private readonly chat: ChatService) {}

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
    socket.on('message', (raw, isBinary) => {
      // Binário não faz parte do protocolo: vai como quadro inválido.
      void this.chat.handle(connection, isBinary ? '' : (raw as Buffer).toString());
    });
  }

  handleDisconnect(socket: WebSocket): void {
    const connection = this.connections.get(socket);
    if (connection) this.chat.disconnect(connection);
  }
}
