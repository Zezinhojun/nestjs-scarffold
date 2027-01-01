export const taskStatuses = ['pendente', 'em_andamento', 'concluida'] as const;
export type TaskStatus = (typeof taskStatuses)[number];

export class Task {
  id!: string;
  title!: string;
  status!: TaskStatus;
  /** AAAA-MM-DD */
  dueDate!: string | null;
}
