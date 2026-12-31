import { Body, Controller, Delete, Get, HttpCode, Param, Post, Put, Query } from '@nestjs/common';

import { TasksService } from '../application/tasks.service.js';
import { CreateTaskDto, ListTasksDto, ReplaceTaskDto, TaskResponseDto } from './task.dto.js';

@Controller('tasks')
export class TasksController {
  constructor(private readonly tasks: TasksService) {}

  @Post()
  create(@Body() { title, dueDate }: CreateTaskDto): Promise<TaskResponseDto> {
    return this.tasks.create(title, dueDate ?? null);
  }

  @Get()
  list(@Query() { limit, offset, status }: ListTasksDto): Promise<TaskResponseDto[]> {
    return this.tasks.list({ limit, offset, where: { status } });
  }

  @Get(':id')
  get(@Param('id') id: string): Promise<TaskResponseDto> {
    return this.tasks.get(id);
  }

  @Put(':id')
  replace(
    @Param('id') id: string,
    @Body() { title, status, dueDate }: ReplaceTaskDto,
  ): Promise<TaskResponseDto> {
    return this.tasks.replace(id, { title, status, dueDate: dueDate ?? null });
  }

  @Delete(':id')
  @HttpCode(204)
  remove(@Param('id') id: string): Promise<void> {
    return this.tasks.remove(id);
  }
}
