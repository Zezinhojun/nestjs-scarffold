import { Injectable, Logger } from '@nestjs/common';

import { Mail, Mailer } from '../domain/mailer.js';

/** Não envia nada: escreve no log, com o token, para usar em desenvolvimento. */
@Injectable()
export class DevMailer implements Mailer {
  private readonly logger = new Logger(DevMailer.name);

  constructor() {
    if (process.env.NODE_ENV === 'production') {
      throw new Error('Não há envio real de e-mail: a aplicação não sobe em produção');
    }
  }

  send(mail: Mail): Promise<void> {
    this.logger.log(JSON.stringify(mail));
    return Promise.resolve();
  }
}
