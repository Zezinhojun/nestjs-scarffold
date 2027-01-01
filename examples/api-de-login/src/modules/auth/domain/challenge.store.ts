export interface Challenge {
  userId: string;
  /** O hash da senha conferida no login: se mudar, o desafio não vale. */
  passwordHash: string;
}

export abstract class ChallengeStore {
  abstract create(
    id: string,
    challenge: Challenge,
    codeHash: string,
    ttlSeconds: number,
  ): Promise<void>;
  /** Atômico. O código certo consome o desafio; o quinto erro o apaga. */
  abstract answer(id: string, codeHash: string): Promise<Challenge | null>;
}
