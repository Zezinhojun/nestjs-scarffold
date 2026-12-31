export abstract class ProfileRepository {
  abstract find(userId: string): Promise<string | null>;
  /** O apelido é único e não muda: `already` se o usuário já tem um. */
  abstract claim(userId: string, nickname: string): Promise<'ok' | 'taken' | 'already'>;
}
