import { randomUUID } from 'node:crypto';

import { Injectable, NotFoundException } from '@nestjs/common';

import { ListOptions } from '../../../core/database/repository.js';
import { Task } from '../domain/task.js';
import { TaskRepository } from '../domain/task.repository.js';

const notFound = () => new NotFoundException('Tarefa não encontrada');

@Injectable()
export class TasksService {
  constructor(private readonly tasks: TaskRepository) {}

  create(title: string, dueDate: string | null): Promise<Task> {
    return this.tasks.save({ id: randomUUID(), title, status: 'pendente', dueDate });
  }

  list(options: ListOptions<Task>): Promise<Task[]> {
    return this.tasks.findAll(options);
  }

  async get(id: string): Promise<Task> {
    const task = await this.tasks.findById(id);
    if (!task) throw notFound();
    return task;
  }

  async replace(id: string, data: Omit<Task, 'id'>): Promise<Task> {
    const task = { id, ...data };
    if (!(await this.tasks.update(task))) throw notFound();
    return task;
  }

  async remove(id: string): Promise<void> {
    if (!(await this.tasks.delete(id))) throw notFound();
  }
}
