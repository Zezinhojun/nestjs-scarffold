import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { QueryFailedError, Repository } from 'typeorm';

import { TypeOrmRepository } from '../../../../core/database/typeorm.repository.js';
import { User } from '../../domain/user.js';
import { UserRepository } from '../../domain/user.repository.js';
import { UserModel } from './user.model.js';

const toUser = ({ id, email, passwordHash, emailConfirmed }: UserModel): User => ({
  id,
  email,
  passwordHash,
  emailConfirmed,
});

@Injectable()
export class TypeOrmUserRepository
  extends TypeOrmRepository<User, UserModel>
  implements UserRepository
{
  constructor(@InjectRepository(UserModel) private readonly users: Repository<UserModel>) {
    super(users, { toDomain: toUser, toModel: toUser });
  }

  async findByEmail(email: string): Promise<User | null> {
    const model = await this.users.findOneBy({ email });
    return model ? toUser(model) : null;
  }

  async insert(user: User): Promise<boolean> {
    try {
      await this.users.insert(toUser(user));
      return true;
    } catch (error) {
      // 23505: violação de unicidade no PostgreSQL.
      const code =
        error instanceof QueryFailedError && (error.driverError as { code?: string }).code;
      if (code === '23505') return false;
      throw error;
    }
  }

  // Atualizações parciais: gravar o usuário inteiro poderia trazer de volta a senha antiga.
  async confirmEmail(id: string): Promise<void> {
    await this.users.update(id, { emailConfirmed: true });
  }

  async setPassword(id: string, passwordHash: string): Promise<void> {
    await this.users.update(id, { passwordHash, emailConfirmed: true });
  }
}
