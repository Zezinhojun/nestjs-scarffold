/** Dispositivos em que o usuário já provou a posse do e-mail. Só o hash é guardado. */
export abstract class DeviceStore {
  abstract remember(userId: string, hash: string, ttlSeconds: number): Promise<void>;
  /** Devolve se é conhecido e, se for, renova o prazo. */
  abstract touch(userId: string, hash: string, ttlSeconds: number): Promise<boolean>;
  abstract forget(userId: string, hash: string): Promise<void>;
  abstract forgetAll(userId: string): Promise<void>;
}
