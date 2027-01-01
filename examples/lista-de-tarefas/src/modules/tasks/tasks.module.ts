import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';

import { TasksService } from './application/tasks.service.js';
import { TaskRepository } from './domain/task.repository.js';
import { TasksController } from './http/tasks.controller.js';
import { TaskModel } from './infrastructure/typeorm/task.model.js';
import { TypeOrmTaskRepository } from './infrastructure/typeorm/typeorm-task.repository.js';

@Module({
  imports: [TypeOrmModule.forFeature([TaskModel])],
  controllers: [TasksController],
  providers: [TasksService, { provide: TaskRepository, useClass: TypeOrmTaskRepository }],
})
export class TasksModule {}
