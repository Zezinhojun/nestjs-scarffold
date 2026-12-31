import { Repository } from '../../../core/database/repository.js';
import { User } from './user.js';

export abstract class UserRepository extends Repository<User> {
  abstract findByEmail(email: string): Promise<User | null>;
  /** Insere sem substituir: devolve false se o e-mail já existe. */
  abstract insert(user: User): Promise<boolean>;
}
