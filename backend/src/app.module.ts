import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { ThrottlerModule, ThrottlerGuard } from '@nestjs/throttler';
import { ScheduleModule } from '@nestjs/schedule';
import { APP_GUARD } from '@nestjs/core';
import { PrismaModule } from './prisma.module';
import { CryptoModule } from './crypto/crypto.module';
import { NotificationsModule } from './notifications/notifications.module';
import { AuthModule } from './auth/auth.module';
import { AuditModule } from './audit/audit.module';
import { CustomersModule } from './customers/customers.module';
import { DevicesModule } from './devices/devices.module';
import { AgentModule } from './agent/agent.module';
import { ScreenConnectModule } from './screenconnect/screenconnect.module';
import { InstallerModule } from './installer/installer.module';
import { AlertsModule } from './alerts/alerts.module';
import { FilesModule } from './files/files.module';
import { DeploymentsModule } from './deployments/deployments.module';
import { DashboardModule } from './dashboard/dashboard.module';
import { ReportsModule } from './reports/reports.module';

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true }),
    PrismaModule,
    CryptoModule,
    NotificationsModule,
    ScheduleModule.forRoot(),
    ThrottlerModule.forRoot([{ ttl: 60_000, limit: 100 }]),
    AuthModule,
    AuditModule,
    CustomersModule,
    DevicesModule,
    AgentModule,
    ScreenConnectModule,
    InstallerModule,
    AlertsModule,
    FilesModule,
    DeploymentsModule,
    DashboardModule,
    ReportsModule,
  ],
  providers: [{ provide: APP_GUARD, useClass: ThrottlerGuard }],
})
export class AppModule {}
