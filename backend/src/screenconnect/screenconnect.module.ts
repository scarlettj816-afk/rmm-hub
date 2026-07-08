import { Module } from '@nestjs/common';
import { ScreenConnectService } from './screenconnect.service';
import { ScreenConnectSettingsService } from './screenconnect-settings.service';
import { ScreenConnectSettingsController } from './screenconnect-settings.controller';
import { AuthModule } from '../auth/auth.module';
import { AuditModule } from '../audit/audit.module';

@Module({
  imports: [AuthModule, AuditModule],
  controllers: [ScreenConnectSettingsController],
  providers: [ScreenConnectService, ScreenConnectSettingsService],
  exports: [ScreenConnectService, ScreenConnectSettingsService],
})
export class ScreenConnectModule {}
