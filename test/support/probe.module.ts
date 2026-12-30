import { Controller, Get, Module, ServiceUnavailableException } from '@nestjs/common';

@Controller('probe')
class ProbeController {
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
