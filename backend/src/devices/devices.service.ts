import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../prisma.service';
import { ScreenConnectService } from '../screenconnect/screenconnect.service';
import { AuditService } from '../audit/audit.service';
import { CreateCommandDto } from './dto';

const OFFLINE_CUTOFF_MS = 3 * 60_000;

@Injectable()
export class DevicesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly screenConnect: ScreenConnectService,
    private readonly audit: AuditService,
  ) {}

  private computeStatus(lastSeenAt: Date | null, stored: string): string {
    if (lastSeenAt && lastSeenAt.getTime() > Date.now() - OFFLINE_CUTOFF_MS) {
      return stored;
    }
    return 'OFFLINE';
  }

  async list(orgId: string, customerId?: string) {
    const devices = await this.prisma.device.findMany({
      where: {
        customer: { organizationId: orgId },
        ...(customerId ? { customerId } : {}),
      },
      include: { customer: { select: { id: true, name: true } } },
      orderBy: { hostname: 'asc' },
    });

    return devices.map((d) => ({
      ...d,
      status: this.computeStatus(d.lastSeenAt, d.status),
    }));
  }

  async search(orgId: string, query: string) {
    const q = query.trim();
    if (!q) return [];
    const devices = await this.prisma.device.findMany({
      where: {
        customer: { organizationId: orgId },
        OR: [
          { hostname: { contains: q } },
          { localIp: { contains: q } },
          { publicIp: { contains: q } },
          { customer: { name: { contains: q } } },
        ],
      },
      include: { customer: { select: { id: true, name: true } } },
      take: 25,
    });
    return devices.map((d) => ({
      ...d,
      status: this.computeStatus(d.lastSeenAt, d.status),
    }));
  }

  private async getOwnedDevice(orgId: string, deviceId: string) {
    const device = await this.prisma.device.findUnique({
      where: { id: deviceId },
      include: { customer: true },
    });
    if (!device || device.customer.organizationId !== orgId) {
      throw new NotFoundException('Device not found');
    }
    return device;
  }

  async get(orgId: string, deviceId: string) {
    const device = await this.getOwnedDevice(orgId, deviceId);
    return { ...device, status: this.computeStatus(device.lastSeenAt, device.status) };
  }

  async launchScreenConnect(orgId: string, deviceId: string, userId: string) {
    const device = await this.getOwnedDevice(orgId, deviceId);
    const sessionName = device.screenConnectSessionId ?? device.hostname;
    const result = await this.screenConnect.buildLaunchUrl(
      orgId,
      sessionName,
      device.screenConnectGroupPath ?? 'All Machines',
    );
    await this.audit.log({
      organizationId: orgId,
      userId,
      action: 'device.screenconnect_launch',
      target: deviceId,
      metadata: { hostname: device.hostname },
    });
    return result;
  }

  async createCommand(
    orgId: string,
    deviceId: string,
    dto: CreateCommandDto,
    userId: string,
  ) {
    const device = await this.getOwnedDevice(orgId, deviceId);
    const command = await this.prisma.command.create({
      data: {
        deviceId,
        shell: dto.shell,
        script: dto.script,
        issuedByUserId: userId,
      },
    });
    await this.audit.log({
      organizationId: orgId,
      userId,
      action: 'device.run_command',
      target: deviceId,
      metadata: { hostname: device.hostname, shell: dto.shell },
    });
    return command;
  }

  async listCommands(orgId: string, deviceId: string) {
    await this.getOwnedDevice(orgId, deviceId);
    return this.prisma.command.findMany({
      where: { deviceId },
      orderBy: { createdAt: 'desc' },
      take: 50,
    });
  }

  async getCommand(orgId: string, deviceId: string, commandId: string) {
    await this.getOwnedDevice(orgId, deviceId);
    const command = await this.prisma.command.findUnique({ where: { id: commandId } });
    if (!command || command.deviceId !== deviceId) {
      throw new NotFoundException('Command not found');
    }
    return command;
  }

  async restart(orgId: string, deviceId: string, userId: string) {
    return this.quickCommand(orgId, deviceId, userId, 'CMD', 'shutdown /r /t 5', 'device.restart');
  }

  async shutdown(orgId: string, deviceId: string, userId: string) {
    return this.quickCommand(orgId, deviceId, userId, 'CMD', 'shutdown /s /t 5', 'device.shutdown');
  }

  async viewServices(orgId: string, deviceId: string, userId: string) {
    const script =
      'Get-Service | Select-Object Name,DisplayName,Status | ConvertTo-Json -Compress';
    return this.quickCommand(orgId, deviceId, userId, 'POWERSHELL', script, 'device.view_services');
  }

  async viewInstalledSoftware(orgId: string, deviceId: string, userId: string) {
    const script =
      "Get-ItemProperty 'HKLM:\\Software\\Wow6432Node\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\*','HKLM:\\Software\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\*' -ErrorAction SilentlyContinue | Where-Object { $_.DisplayName } | Select-Object DisplayName,DisplayVersion,Publisher | ConvertTo-Json -Compress";
    return this.quickCommand(orgId, deviceId, userId, 'POWERSHELL', script, 'device.view_software');
  }

  async wakeOnLan(orgId: string, deviceId: string, userId: string) {
    const target = await this.getOwnedDevice(orgId, deviceId);
    if (!target.macAddress) {
      throw new BadRequestException(
        'This device has no recorded MAC address - it must have checked in at least once first.',
      );
    }

    const peer = await this.prisma.device.findFirst({
      where: {
        customerId: target.customerId,
        id: { not: target.id },
        status: 'ONLINE',
      },
    });
    if (!peer) {
      throw new BadRequestException(
        'No other online device found for this customer to relay the wake packet. ' +
          'Wake-on-LAN needs at least one other online machine on the same network.',
      );
    }

    const mac = target.macAddress.replace(/[^0-9A-Fa-f]/g, '').toUpperCase();
    if (mac.length !== 12) {
      throw new BadRequestException('Stored MAC address is not in a recognizable format.');
    }

    // Standard Wake-on-LAN magic packet: six 0xFF bytes followed by the
    // target MAC address repeated 16 times (102 bytes total), broadcast on
    // UDP port 9. Built as one hex string here rather than assembled
    // byte-by-byte in PowerShell, so there's a single obviously-correct
    // place this could go wrong instead of two.
    const packetHex = 'FF'.repeat(6) + mac.repeat(16);

    const script =
      `$hex = "${packetHex}"; ` +
      `$bytes = New-Object byte[] ($hex.Length / 2); ` +
      `for ($i = 0; $i -lt $hex.Length; $i += 2) { $bytes[$i/2] = [Convert]::ToByte($hex.Substring($i,2),16) } ; ` +
      `$udp = New-Object System.Net.Sockets.UdpClient; $udp.EnableBroadcast = $true; ` +
      `$udp.Connect([System.Net.IPAddress]::Broadcast, 9); ` +
      `$udp.Send($bytes, $bytes.Length) | Out-Null; $udp.Close()`;

    const command = await this.prisma.command.create({
      data: { deviceId: peer.id, shell: 'POWERSHELL', script, issuedByUserId: userId },
    });

    await this.audit.log({
      organizationId: orgId,
      userId,
      action: 'device.wake_on_lan',
      target: deviceId,
      metadata: { relayDeviceId: peer.id, relayHostname: peer.hostname },
    });

    return { queuedOnPeer: peer.hostname, commandId: command.id };
  }

  private async quickCommand(
    orgId: string,
    deviceId: string,
    userId: string,
    shell: 'CMD' | 'POWERSHELL',
    script: string,
    auditAction: string,
  ) {
    const device = await this.getOwnedDevice(orgId, deviceId);
    const command = await this.prisma.command.create({
      data: { deviceId, shell, script, issuedByUserId: userId },
    });
    await this.audit.log({
      organizationId: orgId,
      userId,
      action: auditAction,
      target: deviceId,
      metadata: { hostname: device.hostname },
    });
    return command;
  }
}
