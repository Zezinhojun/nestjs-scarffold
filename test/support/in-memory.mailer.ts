import { Mail, Mailer } from '../../src/modules/auth/domain/mailer.js';

export class InMemoryMailer implements Mailer {
  readonly sent: Mail[] = [];

  send(mail: Mail): Promise<void> {
    this.sent.push(mail);
    return Promise.resolve();
  }

  /** O token do último e-mail desse tipo para o endereço. */
  token(to: string, kind: 'confirm' | 'reset'): string {
    const mail = this.sent.findLast((item) => item.to === to && item.kind === kind);
    if (!mail || !('token' in mail)) throw new Error(`sem e-mail ${kind} para ${to}`);
    return mail.token;
  }
}
