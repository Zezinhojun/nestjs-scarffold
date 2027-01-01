export abstract class SendCounter {
  /** Soma um e devolve o total do usuário na janela, contando todas as instâncias. */
  abstract hit(userId: string, windowSeconds: number): Promise<number>;
}
