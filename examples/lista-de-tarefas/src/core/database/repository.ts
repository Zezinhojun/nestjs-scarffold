export interface Page {
  limit: number;
  offset: number;
}

/**
 * Igualdade, campos combinados com E. Os adapters esperam os mesmos nomes de
 * campo no domínio e no modelo do banco.
 */
export type Filter<T> = { [K in keyof T]?: NonNullable<T[K]> };

export interface ListOptions<T> extends Page {
  where?: Filter<T>;
}

/** A porta de persistência. Não importe nada de ORM aqui. */
export abstract class Repository<T extends { id: string }> {
  /** Grava; substitui se o id já existe. */
  abstract save(entity: T): Promise<T>;
  /** Atualiza sem criar: devolve false se o id não existe. */
  abstract update(entity: T): Promise<boolean>;
  abstract findById(id: string): Promise<T | null>;
  /** Ordenado por id. */
  abstract findAll(options: ListOptions<T>): Promise<T[]>;
  /** Devolve false se o id não existe. */
  abstract delete(id: string): Promise<boolean>;
}
