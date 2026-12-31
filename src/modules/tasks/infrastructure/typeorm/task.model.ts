import { Column, Entity, PrimaryColumn } from 'typeorm';

import type { TaskStatus } from '../../domain/task.js';

@Entity('tasks')
export class TaskModel {
  @PrimaryColumn('varchar')
  id!: string;

  @Column('varchar')
  title!: string;

  @Column('varchar')
  status!: TaskStatus;

  @Column('varchar', { nullable: true })
  dueDate!: string | null;
}
