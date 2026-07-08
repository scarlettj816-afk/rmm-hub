import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma.service';
import { SecretBox } from '../crypto/secret-box';
import { AuditService } from '../audit/audit.service';
import { UpdateScreenConnectSettingsDto } from './dto';

@Injectable()
export class ScreenConnectSettingsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly secretBox: SecretBox,
    private readonly audit: AuditService,
  ) {}

  async get(orgId: string) {
    const settings = await this.prisma.screenConnectSettings.findUnique({
      where: { organizationId: orgId },
    });
    if (!settings) return { baseUrl: null, hasApiKey: false };
    return { baseUrl: settings.baseUrl, hasApiKey: !!settings.apiKeyEncrypted };
  }

  /** Internal use only (ScreenConnectService) — returns the decrypted key. */
  async getInternal(orgId: string) {
    const settings = await this.prisma.screenConnectSettings.findUnique({
      where: { organizationId: orgId },
    });
    if (!settings) return null;
    return {
      baseUrl: settings.baseUrl,
      apiKey: settings.apiKeyEncrypted
        ? this.secretBox.decrypt(settings.apiKeyEncrypted)
        : null,
    };
  }

  async update(
    orgId: string,
    dto: UpdateScreenConnectSettingsDto,
    userId: string,
  ) {
    const apiKeyEncrypted = dto.apiKey ? this.secretBox.encrypt(dto.apiKey) : undefined;

    const settings = await this.prisma.screenConnectSettings.upsert({
      where: { organizationId: orgId },
      create: {
        organizationId: orgId,
        baseUrl: dto.baseUrl.replace(/\/+$/, ''),
        apiKeyEncrypted: apiKeyEncrypted ?? null,
      },
      update: {
        baseUrl: dto.baseUrl.replace(/\/+$/, ''),
        // Only overwrite the stored key if a new one was actually provided,
        // so re-saving the URL alone doesn't clear a previously-set key.
        ...(apiKeyEncrypted !== undefined ? { apiKeyEncrypted } : {}),
      },
    });

    await this.audit.log({
      organizationId: orgId,
      userId,
      action: 'screenconnect_settings.update',
      metadata: { baseUrl: settings.baseUrl, apiKeyChanged: !!apiKeyEncrypted },
    });

    return { baseUrl: settings.baseUrl, hasApiKey: !!settings.apiKeyEncrypted };
  }
}
