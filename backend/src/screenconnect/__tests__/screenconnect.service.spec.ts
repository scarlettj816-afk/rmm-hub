import { ScreenConnectService } from '../screenconnect.service';

describe('ScreenConnectService', () => {
  it('throws a clear error when no settings exist yet for the org', async () => {
    const settingsService = { getInternal: jest.fn().mockResolvedValue(null) } as any;
    const service = new ScreenConnectService(settingsService);

    await expect(service.buildLaunchUrl('org-1', 'DESKTOP-ABC')).rejects.toThrow(
      /not configured/i,
    );
  });

  it('falls back to a name-based deep link when no API key is set', async () => {
    const settingsService = {
      getInternal: jest.fn().mockResolvedValue({
        baseUrl: 'https://acme.screenconnect.com',
        apiKey: null,
      }),
    } as any;
    const service = new ScreenConnectService(settingsService);

    const result = await service.buildLaunchUrl('org-1', 'DESKTOP-ABC', 'All Machines');

    expect(result.resolvedLive).toBe(false);
    expect(result.url).toBe(
      'https://acme.screenconnect.com/Host#Access/All%20Machines//DESKTOP-ABC',
    );
  });

  it('reports configured=true only once settings exist', async () => {
    const withSettings = {
      getInternal: jest.fn().mockResolvedValue({ baseUrl: 'https://x.screenconnect.com', apiKey: null }),
    } as any;
    const withoutSettings = { getInternal: jest.fn().mockResolvedValue(null) } as any;

    expect(await new ScreenConnectService(withSettings).isConfigured('org-1')).toBe(true);
    expect(await new ScreenConnectService(withoutSettings).isConfigured('org-1')).toBe(false);
  });
});
