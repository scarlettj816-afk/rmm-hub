import { Injectable, UnauthorizedException } from '@nestjs/common';
import { randomBytes } from 'crypto';
import { PrismaService } from '../prisma.service';
import { AlertsService } from '../alerts/alerts.service';
import { TelegramService } from '../notifications/telegram.service';
import { RegisterAgentDto, HeartbeatDto, CommandResultDto } from './dto';

@Injectable()
export class AgentService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly alerts: AlertsService,
    private readonly telegram: TelegramService,
  ) {}

  async register(dto: RegisterAgentDto) {
    const installToken = await this.prisma.agentToken.findUnique({
      where: { token: dto.installToken },
      include: { customer: true },
    });

    if (!installToken || installToken.revoked) {
      throw new UnauthorizedException('Invalid or revoked install token');
    }

    const apiKey = randomBytes(32).toString('hex');

    const device = await this.prisma.device.create({
      data: {
        customerId: installToken.customerId,
        hostname: dto.hostname,
        os: dto.os,
        osVersion: dto.osVersion,
        macAddress: dto.macAddress,
        apiKey,
        status: 'ONLINE',
        lastSeenAt: new Date(),
        // Deterministic ScreenConnect session name so the installer can
        // configure the ScreenConnect client with a matching name at
        // install time (see agent/install.ps1 / installer.iss).
        screenConnectSessionId: dto.hostname,
      },
    });

    this.telegram.send(
      `🖥 New device registered\nHostname: ${device.hostname}\nCustomer: ${installToken.customer.name}\nOS: ${dto.os ?? 'unknown'}`,
    );

    return { deviceId: device.id, apiKey };
  }

  private async deviceByApiKey(apiKey: string) {
    const device = await this.prisma.device.findUnique({ where: { apiKey } });
    if (!device) throw new UnauthorizedException('Unknown device API key');
    return device;
  }

  async heartbeat(apiKey: string, dto: HeartbeatDto) {
    const device = await this.deviceByApiKey(apiKey);

    const updated = await this.prisma.device.update({
      where: { id: device.id },
      data: {
        loggedInUser: dto.loggedInUser ?? device.loggedInUser,
        cpu: dto.cpu ?? device.cpu,
        cpuUsagePct: dto.cpuUsagePct ?? device.cpuUsagePct,
        ramTotalMb: dto.ramTotalMb ?? device.ramTotalMb,
        ramUsagePct: dto.ramUsagePct ?? device.ramUsagePct,
        diskTotalGb: dto.diskTotalGb ?? device.diskTotalGb,
        diskUsagePct: dto.diskUsagePct ?? device.diskUsagePct,
        localIp: dto.localIp ?? device.localIp,
        publicIp: dto.publicIp ?? device.publicIp,
        uptimeSeconds: dto.uptimeSeconds ?? device.uptimeSeconds,
        windowsUpdateStatus: dto.windowsUpdateStatus ?? device.windowsUpdateStatus,
        agentVersion: dto.agentVersion ?? device.agentVersion,
        screenConnectSessionId: dto.screenConnectSessionId ?? device.screenConnectSessionId,
        status: 'ONLINE',
        lastSeenAt: new Date(),
      },
    });

    await this.alerts.evaluateDeviceMetrics(updated);

    return { ok: true };
  }

  async resolveOrgIdForDevice(apiKey: string): Promise<string> {
    const device = await this.prisma.device.findUnique({
      where: { apiKey },
      include: { customer: true },
    });
    if (!device) throw new UnauthorizedException('Unknown device API key');
    return device.customer.organizationId;
  }

  async nextCommand(apiKey: string) {
    const device = await this.deviceByApiKey(apiKey);

    const pending = await this.prisma.command.findFirst({
      where: { deviceId: device.id, status: 'PENDING' },
      orderBy: { createdAt: 'asc' },
    });
    if (!pending) return null;

    return this.prisma.command.update({
      where: { id: pending.id },
      data: { status: 'RUNNING', startedAt: new Date() },
    });
  }

  async submitResult(apiKey: string, commandId: string, dto: CommandResultDto) {
    const device = await this.deviceByApiKey(apiKey);

    const command = await this.prisma.command.findUnique({ where: { id: commandId } });
    if (!command || command.deviceId !== device.id) {
      throw new UnauthorizedException('Command does not belong to this device');
    }

    return this.prisma.command.update({
      where: { id: commandId },
      data: {
        status: dto.exitCode === 0 ? 'COMPLETED' : 'FAILED',
        output: dto.output,
        exitCode: dto.exitCode,
        completedAt: new Date(),
      },
    });
  }
}
