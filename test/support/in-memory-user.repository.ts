import { User } from '../../src/modules/auth/domain/user.js';
import { UserRepository } from '../../src/modules/auth/domain/user.repository.js';
import { InMemoryRepository } from './in-memory.repository.js';

export class InMemoryUserRepository extends InMemoryRepository<User> implements UserRepository {
  private readonly emails = new Set<string>();

  async findByEmail(email: string): Promise<User | null> {
    const users = await this.findAll({ limit: Number.MAX_SAFE_INTEGER, offset: 0 });
    return users.find((user) => user.email === email) ?? null;
  }

  async insert(user: User): Promise<boolean> {
    // Sem await antes de reservar o e-mail: duas inserções não passam juntas.
    if (this.emails.has(user.email)) return false;
    this.emails.add(user.email);
    await this.save(user);
    return true;
  }

  async confirmEmail(id: string): Promise<void> {
    await this.patch(id, { emailConfirmed: true });
  }

  async setPassword(id: string, passwordHash: string): Promise<void> {
    await this.patch(id, { passwordHash, emailConfirmed: true });
  }

  private async patch(id: string, changes: Partial<User>): Promise<void> {
    const user = await this.findById(id);
    if (user) await this.update({ ...user, ...changes });
  }
}
