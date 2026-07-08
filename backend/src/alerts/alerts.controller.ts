import { Controller, Get, Param, Post, Query, Req, UseGuards } from '@nestjs/common';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { Roles } from '../auth/decorators/roles.decorator';
import { AlertsService } from './alerts.service';

@UseGuards(JwtAuthGuard, RolesGuard)
@Controller('alerts')
export class AlertsController {
  constructor(private readonly alertsService: AlertsService) {}

  @Get()
  list(@Req() req: any, @Query('status') status?: string) {
    return this.alertsService.list(req.user.orgId, status);
  }

  @Roles('ADMIN', 'TECHNICIAN')
  @Post(':id/acknowledge')
  acknowledge(@Req() req: any, @Param('id') id: string) {
    return this.alertsService.acknowledge(req.user.orgId, id);
  }

  @Roles('ADMIN', 'TECHNICIAN')
  @Post(':id/resolve')
  resolve(@Req() req: any, @Param('id') id: string) {
    return this.alertsService.resolve(req.user.orgId, id);
  }
}
