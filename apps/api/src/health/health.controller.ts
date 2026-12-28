import { Controller, Get } from '@nestjs/common';
import { ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';
import { HealthCheck, HealthCheckService } from '@nestjs/terminus';

@ApiTags('Health')
@Controller('health')
export class HealthController {
  constructor(private readonly health: HealthCheckService) {}

  @Get()
  @HealthCheck()
  @ApiOperation({ summary: 'Check API liveness status' })
  @ApiResponse({ status: 200, description: 'API is healthy' })
  check() {
    return this.health.check([() => ({ api: { status: 'up' } })]);
  }
}
