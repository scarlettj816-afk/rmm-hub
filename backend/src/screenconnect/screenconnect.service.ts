import { Injectable, Logger, BadRequestException } from '@nestjs/common';
import { ScreenConnectSettingsService } from './screenconnect-settings.service';

/**
 * Builds ScreenConnect (ConnectWise Control) deep links for a given device.
 * Settings (base URL, optional API key) come from the database per
 * organization - see screenconnect-settings.service.ts - configured through
 * the dashboard's Settings page, not environment variables. This is what
 * makes "Allow administrators to configure ScreenConnect server URL and
 * credentials" an actual product feature instead of a deploy-time config.
 *
 * Without an API key, launch() builds a deterministic deep link from the
 * group path + session name that the installer configured on the
 * ScreenConnect client (see agent/installer.iss). With an API key, it first
 * tries to confirm a live, connected session via ScreenConnect's REST API
 * and links directly to that session's GUID.
 */
@Injectable()
export class ScreenConnectService {
  private readonly logger = new Logger(ScreenConnectService.name);

  constructor(private readonly settingsService: ScreenConnectSettingsService) {}

  private async resolveLiveSessionId(
    baseUrl: string,
    apiKey: string,
    sessionName: string,
  ): Promise<string | null> {
    try {
      const url = `${baseUrl}/API/v2/sessions?filter=Name eq '${encodeURIComponent(sessionName)}'`;
      const res = await fetch(url, { headers: { Authorization: `Bearer ${apiKey}` } });
      if (!res.ok) {
        this.logger.warn(`ScreenConnect API lookup failed: ${res.status}`);
        return null;
      }
      const sessions = (await res.json()) as Array<{ SessionID: string; IsConnected: boolean }>;
      const match = sessions.find((s) => s.IsConnected) ?? sessions[0];
      return match?.SessionID ?? null;
    } catch (err) {
      this.logger.warn(`ScreenConnect API lookup errored: ${err}`);
      return null;
    }
  }

  async buildLaunchUrl(
    orgId: string,
    sessionName: string,
    groupPath = 'All Machines',
  ): Promise<{ url: string; resolvedLive: boolean }> {
    const settings = await this.settingsService.getInternal(orgId);
    if (!settings?.baseUrl) {
      throw new BadRequestException(
        'ScreenConnect is not configured yet. Set your ScreenConnect URL in Settings.',
      );
    }

    if (settings.apiKey) {
      const liveId = await this.resolveLiveSessionId(settings.baseUrl, settings.apiKey, sessionName);
      if (liveId) {
        return { url: `${settings.baseUrl}/Host#Access/Session/${liveId}`, resolvedLive: true };
      }
    }

    const path = `${groupPath}//${sessionName}`.split('/').map(encodeURIComponent).join('/');
    return { url: `${settings.baseUrl}/Host#Access/${path}`, resolvedLive: false };
  }

  async isConfigured(orgId: string): Promise<boolean> {
    const settings = await this.settingsService.getInternal(orgId);
    return !!settings?.baseUrl;
  }
}
