import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PrismaService } from '../prisma.service';
import { AuditService } from '../audit/audit.service';
import { CreateDeploymentDto } from './dto';

@Injectable()
export class DeploymentsService {
  private readonly publicBaseUrl?: string;

  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    config: ConfigService,
  ) {
    this.publicBaseUrl = config.get<string>('PUBLIC_BASE_URL');
  }

  async create(orgId: string, dto: CreateDeploymentDto, userId: string) {
    if (!this.publicBaseUrl) {
      throw new BadRequestException(
        'PUBLIC_BASE_URL is not configured on the server, so agents would have ' +
          'no reachable address to download the installer from. Set it in .env ' +
          '(the same public HTTPS URL your agents already use) and restart.',
      );
    }

    const file = await this.prisma.uploadedFile.findUnique({
      where: { id: dto.uploadedFileId },
    });
    if (!file || file.organizationId !== orgId) {
      throw new NotFoundException('Uploaded file not found');
    }

    const devices = await this.prisma.device.findMany({
      where: { id: { in: dto.deviceIds }, customer: { organizationId: orgId } },
    });
    if (devices.length !== dto.deviceIds.length) {
      throw new NotFoundException('One or more devices not found in this organization');
    }

    const deployment = await this.prisma.deployment.create({
      data: {
        organizationId: orgId,
        uploadedFileId: file.id,
        installArgs: dto.installArgs,
        status: 'RUNNING',
      },
    });

    const isMsi = file.filename.toLowerCase().endsWith('.msi');
    const args = dto.installArgs ?? (isMsi ? '/quiet /norestart' : '/S');

    for (const device of devices) {
      const downloadUrl = `${this.publicBaseUrl}/agent/files/${file.id}`;

      const script = isMsi
        ? `$dest = "$env:TEMP\\deploy_${file.id}.msi"; ` +
          `Invoke-WebRequest -Uri "${downloadUrl}" -Headers @{"X-Api-Key"="${device.apiKey}"} -OutFile $dest; ` +
          `$p = Start-Process msiexec.exe -ArgumentList "/i $dest ${args}" -Wait -PassThru; exit $p.ExitCode`
        : `$dest = "$env:TEMP\\deploy_${file.id}.exe"; ` +
          `Invoke-WebRequest -Uri "${downloadUrl}" -Headers @{"X-Api-Key"="${device.apiKey}"} -OutFile $dest; ` +
          `$p = Start-Process -FilePath $dest -ArgumentList "${args}" -Wait -PassThru; exit $p.ExitCode`;

      const command = await this.prisma.command.create({
        data: { deviceId: device.id, shell: 'POWERSHELL', script, issuedByUserId: userId },
      });

      await this.prisma.deploymentTarget.create({
        data: {
          deploymentId: deployment.id,
          deviceId: device.id,
          commandId: command.id,
          status: 'RUNNING',
        },
      });
    }

    await this.audit.log({
      organizationId: orgId,
      userId,
      action: 'deployment.create',
      target: deployment.id,
      metadata: { filename: file.filename, deviceCount: devices.length },
    });

    return this.get(orgId, deployment.id);
  }

  async list(orgId: string) {
    const deployments = await this.prisma.deployment.findMany({
      where: { organizationId: orgId },
      include: {
        uploadedFile: { select: { filename: true } },
        targets: { include: { command: true, device: { select: { hostname: true } } } },
      },
      orderBy: { createdAt: 'desc' },
    });
    return deployments.map((d) => this.withComputedStatus(d));
  }

  async get(orgId: string, id: string) {
    const deployment = await this.prisma.deployment.findUnique({
      where: { id },
      include: {
        uploadedFile: { select: { filename: true } },
        targets: { include: { command: true, device: { select: { hostname: true } } } },
      },
    });
    if (!deployment || deployment.organizationId !== orgId) {
      throw new NotFoundException('Deployment not found');
    }
    return this.withComputedStatus(deployment);
  }

  private withComputedStatus(deployment: any) {
    const statuses = deployment.targets.map((t: any) => t.command?.status ?? 'PENDING');
    let status: string;
    if (statuses.every((s: string) => s === 'COMPLETED')) status = 'COMPLETED';
    else if (statuses.some((s: string) => ['PENDING', 'RUNNING'].includes(s))) status = 'RUNNING';
    else if (statuses.every((s: string) => s === 'FAILED')) status = 'FAILED';
    else status = 'PARTIAL';

    return {
      id: deployment.id,
      filename: deployment.uploadedFile.filename,
      installArgs: deployment.installArgs,
      createdAt: deployment.createdAt,
      status,
      targets: deployment.targets.map((t: any) => ({
        deviceId: t.deviceId,
        hostname: t.device.hostname,
        status: t.command?.status ?? 'PENDING',
        exitCode: t.command?.exitCode ?? null,
        output: t.command?.output ?? null,
      })),
    };
  }
}
