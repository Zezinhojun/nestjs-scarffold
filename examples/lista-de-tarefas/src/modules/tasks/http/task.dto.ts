import { ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsIn,
  IsISO8601,
  IsNotEmpty,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
} from 'class-validator';

import { PageDto } from '../../../core/database/page.dto.js';
import type { TaskStatus } from '../domain/task.js';
import { taskStatuses } from '../domain/task.js';

export class CreateTaskDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(255)
  title!: string;

  /** AAAA-MM-DD */
  @IsOptional()
  @Matches(/^\d{4}-\d{2}-\d{2}$/)
  @IsISO8601({ strict: true })
  dueDate?: string | null;
}

export class ReplaceTaskDto extends CreateTaskDto {
  @IsIn(taskStatuses)
  status!: TaskStatus;
}

export class ListTasksDto extends PageDto {
  @ApiPropertyOptional({ enum: taskStatuses })
  @IsOptional()
  @IsIn(taskStatuses)
  status?: TaskStatus;
}

export class TaskResponseDto {
  id!: string;
  title!: string;
  status!: TaskStatus;
  dueDate!: string | null;
}
