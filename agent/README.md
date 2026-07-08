# RMM Agent (Windows)

A single Go binary that:
- Registers itself with the backend using an org install token (embedded by
  the backend at download time — see `../backend/src/installer`)
- Sends a heartbeat + basic inventory every 30s
- Polls for and executes queued CMD/PowerShell commands from the dashboard
- Runs as a proper Windows service (`RMMAgent`), not a foreground process

## What the telemetry fields actually mean

- **Logged-in user**: via `gopsutil`'s session enumeration. Empty at the
  Windows lock/login screen or if nobody's interactively logged in - this is
  correct behavior, not a bug.
- **Public IP**: fetched from `api.ipify.org` on each heartbeat. Returns
  empty if the machine has no outbound internet access - it's a best-effort
  convenience field, not load-bearing for anything else in the platform.
- **Windows Update status**: reports whether the `wuauserv` service is
  running, as a lightweight health signal. This is NOT full patch-compliance
  reporting (which machines are missing which KBs) - that would require the
  Windows Update Agent COM API, a meaningfully larger integration. Worth
  building as a follow-up if patch compliance reporting matters to you.

## Building the binary

Requires Go 1.22+. Cross-compiles fine from macOS/Linux:

```bash
cd agent
GOOS=windows GOARCH=amd64 go build -o rmm-agent.exe .
```

## Packaging as a downloadable installer (EXE)

We use [Inno Setup](https://jrsoftware.org/isinfo.php) because it produces a
single-file silent installer and handles the Windows service registration
and (optionally) ScreenConnect client deployment in one step.

```powershell
# On Windows, with Inno Setup installed:
iscc installer.iss
# -> dist\rmm-agent-installer.exe
```

Copy that file to `backend/dist-agent/rmm-agent-installer.exe`. The backend
serves a byte-patched copy of this exact file per organization — you only
rebuild it when the agent code changes, not per customer.

Before building, edit `ScreenConnectDeployBaseURL` in `installer.iss` — get
this from your ScreenConnect instance under **Admin → your instance → Deploy
client**. Leave it blank to ship an installer that skips ScreenConnect
deployment (you can still install ScreenConnect separately).

## MSI instead of EXE

If your deployment tooling specifically requires an MSI (e.g. for GPO
software deployment), use the [WiX Toolset](https://wixtoolset.org/) instead
of Inno Setup. The service registration and file copy are equivalent; the
difference is WiX authors an `.wxs` XML manifest rather than a `.iss` script.
A minimal starting point:

```xml
<Wix xmlns="http://wixtoolset.org/schemas/v4/wxs">
  <Package Name="RMM Agent" Manufacturer="Your Company" Version="1.0.0"
           UpgradeCode="PUT-A-GENERATED-GUID-HERE">
    <StandardDirectory Id="ProgramFiles64Folder">
      <Directory Id="INSTALLFOLDER" Name="RMMAgent">
        <Component Id="AgentBinary" Guid="PUT-A-GENERATED-GUID-HERE">
          <File Source="rmm-agent.exe" KeyPath="yes" />
          <ServiceInstall Id="RMMAgentService" Name="RMMAgent"
                          Start="auto" Type="ownProcess" ErrorControl="normal" />
          <ServiceControl Id="RMMAgentServiceControl" Name="RMMAgent"
                           Start="install" Stop="both" Remove="uninstall" />
        </Component>
      </Directory>
    </StandardDirectory>
    <Feature Id="Main">
      <ComponentRef Id="AgentBinary" />
    </Feature>
  </Package>
</Wix>
```

Build with `wix build installer.wxs -o dist/rmm-agent-installer.msi`. Note
the placeholder byte-patching technique in `installer.service.ts` works
identically against an MSI, since MSIs also embed the exe as a data stream —
just confirm the placeholder string survives MSI compression (set the
`Cabinet` compression level to `none` or `mszip`, not `high`, so a byte-exact
find/replace remains possible on the packaged file).

## Debugging without installing as a service

```powershell
.\rmm-agent.exe
```

Runs in the foreground with logs to the console. Registration state is
cached under `%PROGRAMDATA%\RMMAgent\state.json` — delete it to force
re-registration.
