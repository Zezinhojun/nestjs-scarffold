import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { QueryFailedError, Repository } from 'typeorm';

import { TypeOrmRepository } from '../../../../core/database/typeorm.repository.js';
import { User } from '../../domain/user.js';
import { UserRepository } from '../../domain/user.repository.js';
import { UserModel } from './user.model.js';

const toUser = ({ id, email, passwordHash }: UserModel): User => ({ id, email, passwordHash });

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
}
