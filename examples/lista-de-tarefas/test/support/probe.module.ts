import { Body, Controller, Get, Module, Post, ServiceUnavailableException } from '@nestjs/common';
import { IsEmail } from 'class-validator';

class ProbeDto {
  @IsEmail()
  email!: string;
}

@Controller('probe')
class ProbeController {
  @Post()
  create(@Body() body: ProbeDto): ProbeDto {
    return body;
  }

  @Get('boom')
  boom(): never {
    throw new Error('segredo');
  }

  @Get('unavailable')
  unavailable(): never {
    throw new ServiceUnavailableException('db host x');
  }
}

@Module({ controllers: [ProbeController] })
export class ProbeModule {}
