import {
  Body,
  Controller,
  Get,
  Param,
  Post,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { Roles } from '../auth/decorators/roles.decorator';
import { DevicesService } from './devices.service';
import { CreateCommandDto } from './dto';

@UseGuards(JwtAuthGuard, RolesGuard)
@Controller('devices')
export class DevicesController {
  constructor(private readonly devicesService: DevicesService) {}

  @Get()
  list(@Req() req: any, @Query('customerId') customerId?: string) {
    return this.devicesService.list(req.user.orgId, customerId);
  }

  @Get('search')
  search(@Req() req: any, @Query('q') q: string) {
    return this.devicesService.search(req.user.orgId, q ?? '');
  }

  @Get(':id')
  get(@Req() req: any, @Param('id') id: string) {
    return this.devicesService.get(req.user.orgId, id);
  }

  @Post(':id/screenconnect/launch')
  launchScreenConnect(@Req() req: any, @Param('id') id: string) {
    return this.devicesService.launchScreenConnect(req.user.orgId, id, req.user.sub);
  }

  @Roles('ADMIN', 'TECHNICIAN')
  @Post(':id/commands')
  createCommand(@Req() req: any, @Param('id') id: string, @Body() dto: CreateCommandDto) {
    return this.devicesService.createCommand(req.user.orgId, id, dto, req.user.sub);
  }

  @Get(':id/commands')
  listCommands(@Req() req: any, @Param('id') id: string) {
    return this.devicesService.listCommands(req.user.orgId, id);
  }

  @Get(':id/commands/:commandId')
  getCommand(@Req() req: any, @Param('id') id: string, @Param('commandId') commandId: string) {
    return this.devicesService.getCommand(req.user.orgId, id, commandId);
  }

  @Roles('ADMIN', 'TECHNICIAN')
  @Post(':id/actions/restart')
  restart(@Req() req: any, @Param('id') id: string) {
    return this.devicesService.restart(req.user.orgId, id, req.user.sub);
  }

  @Roles('ADMIN', 'TECHNICIAN')
  @Post(':id/actions/shutdown')
  shutdown(@Req() req: any, @Param('id') id: string) {
    return this.devicesService.shutdown(req.user.orgId, id, req.user.sub);
  }

  @Roles('ADMIN', 'TECHNICIAN')
  @Post(':id/actions/wake-on-lan')
  wakeOnLan(@Req() req: any, @Param('id') id: string) {
    return this.devicesService.wakeOnLan(req.user.orgId, id, req.user.sub);
  }

  @Post(':id/actions/view-services')
  viewServices(@Req() req: any, @Param('id') id: string) {
    return this.devicesService.viewServices(req.user.orgId, id, req.user.sub);
  }

  @Post(':id/actions/view-software')
  viewInstalledSoftware(@Req() req: any, @Param('id') id: string) {
    return this.devicesService.viewInstalledSoftware(req.user.orgId, id, req.user.sub);
  }
}
