export interface Page {
  limit: number;
  offset: number;
}

/** A porta de persistência. Não importe nada de ORM aqui. */
export abstract class Repository<T extends { id: string }> {
  /** Grava; substitui se o id já existe. */
  abstract save(entity: T): Promise<T>;
  /** Atualiza sem criar: devolve false se o id não existe. */
  abstract update(entity: T): Promise<boolean>;
  abstract findById(id: string): Promise<T | null>;
  /** Ordenado por id. */
  abstract findAll(page: Page): Promise<T[]>;
  /** Devolve false se o id não existe. */
  abstract delete(id: string): Promise<boolean>;
}
