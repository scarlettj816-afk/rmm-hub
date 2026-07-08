import { Injectable, Logger, NotFoundException } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { ConfigService } from '@nestjs/config';
import { PrismaService } from '../prisma.service';
import { EmailService } from './email.service';

interface Thresholds {
  warning: number;
  critical: number;
}

@Injectable()
export class AlertsService {
  private readonly logger = new Logger(AlertsService.name);
  private readonly cpu: Thresholds;
  private readonly ram: Thresholds;
  private readonly disk: Thresholds;
  private readonly offlineCutoffMs = 3 * 60_000;

  constructor(
    private readonly prisma: PrismaService,
    private readonly email: EmailService,
    config: ConfigService,
  ) {
    this.cpu = {
      warning: Number(config.get('CPU_ALERT_WARNING_PCT') ?? 80),
      critical: Number(config.get('CPU_ALERT_CRITICAL_PCT') ?? 95),
    };
    this.ram = {
      warning: Number(config.get('RAM_ALERT_WARNING_PCT') ?? 85),
      critical: Number(config.get('RAM_ALERT_CRITICAL_PCT') ?? 95),
    };
    this.disk = {
      warning: Number(config.get('DISK_ALERT_WARNING_PCT') ?? 85),
      critical: Number(config.get('DISK_ALERT_CRITICAL_PCT') ?? 95),
    };
  }

  /** Called on every agent heartbeat with the freshly-updated device row. */
  async evaluateDeviceMetrics(device: {
    id: string;
    hostname: string;
    cpuUsagePct: number | null;
    ramUsagePct: number | null;
    diskUsagePct: number | null;
  }): Promise<void> {
    // Coming back online resolves any open OFFLINE alert immediately.
    await this.resolveOpenAlert(device.id, 'OFFLINE');

    await this.checkMetric(device, 'CPU', device.cpuUsagePct, this.cpu);
    await this.checkMetric(device, 'RAM', device.ramUsagePct, this.ram);
    await this.checkMetric(device, 'DISK', device.diskUsagePct, this.disk);
  }

  private async checkMetric(
    device: { id: string; hostname: string },
    type: 'CPU' | 'RAM' | 'DISK',
    value: number | null,
    thresholds: Thresholds,
  ) {
    if (value === null || value === undefined) return;

    if (value < thresholds.warning) {
      await this.resolveOpenAlert(device.id, type);
      return;
    }

    const severity = value >= thresholds.critical ? 'CRITICAL' : 'WARNING';
    const existing = await this.prisma.alert.findFirst({
      where: { deviceId: device.id, type, status: { in: ['OPEN', 'ACKNOWLEDGED'] } },
    });

    const message = `${type} usage at ${value.toFixed(1)}% on ${device.hostname}`;

    if (existing) {
      if (existing.severity !== severity) {
        await this.prisma.alert.update({
          where: { id: existing.id },
          data: { severity, message },
        });
      }
      return; // don't re-notify on every heartbeat for an already-open alert
    }

    await this.prisma.alert.create({
      data: { deviceId: device.id, type, severity, message },
    });
    await this.email.sendAlert(`[${severity}] ${message}`, message);
  }

  private async resolveOpenAlert(deviceId: string, type: 'CPU' | 'RAM' | 'DISK' | 'OFFLINE') {
    await this.prisma.alert.updateMany({
      where: { deviceId, type, status: { in: ['OPEN', 'ACKNOWLEDGED'] } },
      data: { status: 'RESOLVED', resolvedAt: new Date() },
    });
  }

  /** Runs every minute; flags devices that have stopped checking in. */
  @Cron(CronExpression.EVERY_MINUTE)
  async checkOfflineDevices(): Promise<void> {
    const cutoff = new Date(Date.now() - this.offlineCutoffMs);
    const staleDevices = await this.prisma.device.findMany({
      where: {
        lastSeenAt: { lt: cutoff },
        alerts: { none: { type: 'OFFLINE', status: { in: ['OPEN', 'ACKNOWLEDGED'] } } },
      },
      select: { id: true, hostname: true },
    });

    for (const device of staleDevices) {
      const message = `${device.hostname} has not checked in since before ${cutoff.toISOString()}`;
      await this.prisma.alert.create({
        data: { deviceId: device.id, type: 'OFFLINE', severity: 'CRITICAL', message },
      });
      await this.email.sendAlert(`[OFFLINE] ${device.hostname}`, message);
    }
  }

  async list(orgId: string, status?: string) {
    return this.prisma.alert.findMany({
      where: {
        device: { customer: { organizationId: orgId } },
        ...(status ? { status: status as any } : {}),
      },
      include: { device: { select: { hostname: true, id: true } } },
      orderBy: { createdAt: 'desc' },
      take: 200,
    });
  }

  async acknowledge(orgId: string, alertId: string) {
    await this.assertOwned(orgId, alertId);
    return this.prisma.alert.update({
      where: { id: alertId },
      data: { status: 'ACKNOWLEDGED' },
    });
  }

  async resolve(orgId: string, alertId: string) {
    await this.assertOwned(orgId, alertId);
    return this.prisma.alert.update({
      where: { id: alertId },
      data: { status: 'RESOLVED', resolvedAt: new Date() },
    });
  }

  private async assertOwned(orgId: string, alertId: string) {
    const alert = await this.prisma.alert.findUnique({
      where: { id: alertId },
      include: { device: { include: { customer: true } } },
    });
    if (!alert || alert.device.customer.organizationId !== orgId) {
      throw new NotFoundException('Alert not found');
    }
  }
}
