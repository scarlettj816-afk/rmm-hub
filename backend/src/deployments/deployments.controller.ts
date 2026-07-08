import { Body, Controller, Get, Param, Post, Req, UseGuards } from '@nestjs/common';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { Roles } from '../auth/decorators/roles.decorator';
import { DeploymentsService } from './deployments.service';
import { CreateDeploymentDto } from './dto';

@UseGuards(JwtAuthGuard, RolesGuard)
@Controller('deployments')
export class DeploymentsController {
  constructor(private readonly deploymentsService: DeploymentsService) {}

  @Roles('ADMIN', 'TECHNICIAN')
  @Post()
  create(@Req() req: any, @Body() dto: CreateDeploymentDto) {
    return this.deploymentsService.create(req.user.orgId, dto, req.user.sub);
  }

  @Get()
  list(@Req() req: any) {
    return this.deploymentsService.list(req.user.orgId);
  }

  @Get(':id')
  get(@Req() req: any, @Param('id') id: string) {
    return this.deploymentsService.get(req.user.orgId, id);
  }
}
