export abstract class AttemptCounter {
  /** Soma um e devolve o total da janela, que começa na primeira soma. Atômico. */
  abstract hit(key: string, windowSeconds: number): Promise<number>;
  abstract reset(key: string): Promise<void>;
}
