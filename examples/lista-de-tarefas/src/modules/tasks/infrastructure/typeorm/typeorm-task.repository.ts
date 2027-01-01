import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';

import { TypeOrmRepository } from '../../../../core/database/typeorm.repository.js';
import { Task } from '../../domain/task.js';
import { TaskRepository } from '../../domain/task.repository.js';
import { TaskModel } from './task.model.js';

@Injectable()
export class TypeOrmTaskRepository
  extends TypeOrmRepository<Task, TaskModel>
  implements TaskRepository
{
  constructor(@InjectRepository(TaskModel) orm: Repository<TaskModel>) {
    super(orm, {
      toDomain: ({ id, title, status, dueDate }) => ({ id, title, status, dueDate }),
      toModel: ({ id, title, status, dueDate }) => ({ id, title, status, dueDate }),
    });
  }
}
