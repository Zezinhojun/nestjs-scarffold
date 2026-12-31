import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { QueryFailedError, Repository } from 'typeorm';

import { ProfileRepository } from '../../domain/profile.repository.js';
import { ProfileModel } from './profile.model.js';

@Injectable()
export class TypeOrmProfileRepository implements ProfileRepository {
  constructor(
    @InjectRepository(ProfileModel) private readonly profiles: Repository<ProfileModel>,
  ) {}

  async find(userId: string): Promise<string | null> {
    return (await this.profiles.findOneBy({ userId }))?.nickname ?? null;
  }

  async claim(userId: string, nickname: string): Promise<'ok' | 'taken' | 'already'> {
    try {
      await this.profiles.insert({ userId, nickname });
      return 'ok';
    } catch (error) {
      // 23505: violação de unicidade no PostgreSQL, do usuário ou do apelido.
      const code =
        error instanceof QueryFailedError && (error.driverError as { code?: string }).code;
      if (code !== '23505') throw error;
      return (await this.find(userId)) ? 'already' : 'taken';
    }
  }
}
