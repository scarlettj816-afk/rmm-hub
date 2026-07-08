import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma.service';

const OFFLINE_CUTOFF_MS = 3 * 60_000;

@Injectable()
export class DashboardService {
  constructor(private readonly prisma: PrismaService) {}

  async summary(orgId: string) {
    const cutoff = new Date(Date.now() - OFFLINE_CUTOFF_MS);

    const [totalDevices, onlineDevices, customerCount, recentAlerts, recentActivity] =
      await Promise.all([
        this.prisma.device.count({ where: { customer: { organizationId: orgId } } }),
        this.prisma.device.count({
          where: { customer: { organizationId: orgId }, lastSeenAt: { gt: cutoff } },
        }),
        this.prisma.customer.count({ where: { organizationId: orgId } }),
        this.prisma.alert.findMany({
          where: {
            device: { customer: { organizationId: orgId } },
            status: { in: ['OPEN', 'ACKNOWLEDGED'] },
          },
          include: { device: { select: { hostname: true } } },
          orderBy: { createdAt: 'desc' },
          take: 10,
        }),
        this.prisma.auditLog.findMany({
          where: { organizationId: orgId, userId: { not: null } },
          include: { user: { select: { email: true } } },
          orderBy: { createdAt: 'desc' },
          take: 15,
        }),
      ]);

    return {
      totalDevices,
      onlineDevices,
      offlineDevices: totalDevices - onlineDevices,
      customerCount,
      recentAlerts,
      recentActivity,
    };
  }
}
