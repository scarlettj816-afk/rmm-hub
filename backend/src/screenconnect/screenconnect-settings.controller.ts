import { Body, Controller, Get, Post, Req, UseGuards } from '@nestjs/common';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { Roles } from '../auth/decorators/roles.decorator';
import { ScreenConnectSettingsService } from './screenconnect-settings.service';
import { UpdateScreenConnectSettingsDto } from './dto';

@UseGuards(JwtAuthGuard, RolesGuard)
@Controller('settings/screenconnect')
export class ScreenConnectSettingsController {
  constructor(private readonly settingsService: ScreenConnectSettingsService) {}

  @Get()
  get(@Req() req: any) {
    return this.settingsService.get(req.user.orgId);
  }

  @Roles('ADMIN')
  @Post()
  update(@Req() req: any, @Body() dto: UpdateScreenConnectSettingsDto) {
    return this.settingsService.update(req.user.orgId, dto, req.user.sub);
  }
}
