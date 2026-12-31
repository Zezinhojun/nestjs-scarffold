export type Mail =
  | { to: string; kind: 'confirm' | 'reset'; token: string }
  | { to: string; kind: 'already-registered' };

export abstract class Mailer {
  abstract send(mail: Mail): Promise<void>;
}
