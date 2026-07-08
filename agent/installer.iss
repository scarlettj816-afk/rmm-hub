; Builds rmm-agent-installer.exe from the compiled rmm-agent.exe.
; Requires Inno Setup 6 (https://jrsoftware.org/isinfo.php) to compile.
;
; Build steps (run on/in a Windows environment, e.g. CI runner):
;   1. GOOS=windows GOARCH=amd64 go build -o rmm-agent.exe .
;   2. iscc installer.iss
;   3. Output: dist\rmm-agent-installer.exe
;      -> copy this to backend/dist-agent/rmm-agent-installer.exe
;
; The install token is NOT baked in here — it stays as the placeholder
; string inside rmm-agent.exe and gets patched per-organization by the
; backend at download time (see backend/src/installer/installer.service.ts).
; This script only needs to run once in CI, not once per customer.

#define MyAppName "RMM Agent"
#define MyAppVersion "1.0.0"
#define MyAppExeName "rmm-agent.exe"

; Set this to your ScreenConnect instance's client deployment base URL,
; found under Admin > your instance > "Deploy client" in ScreenConnect.
; Leave blank to skip ScreenConnect client deployment during install.
#define ScreenConnectDeployBaseURL ""

[Setup]
AppName={#MyAppName}
AppVersion={#MyAppVersion}
DefaultDirName={autopf}\RMMAgent
DefaultGroupName=RMM Agent
DisableProgramGroupPage=yes
OutputDir=dist
OutputBaseFilename=rmm-agent-installer
Compression=lzma2
SolidCompression=yes
PrivilegesRequired=admin
ArchitecturesInstallIn64BitMode=x64

[Files]
Source: "rmm-agent.exe"; DestDir: "{app}"; Flags: ignoreversion

[Run]
; Register and start the Windows service.
Filename: "sc.exe"; Parameters: "create RMMAgent binPath= ""{app}\{#MyAppExeName}"" start= auto DisplayName= ""RMM Agent"""; Flags: runhidden waituntilterminated
Filename: "sc.exe"; Parameters: "description RMMAgent ""Remote monitoring and management agent."""; Flags: runhidden waituntilterminated
Filename: "sc.exe"; Parameters: "start RMMAgent"; Flags: runhidden waituntilterminated
; Auto-restart the service if it ever crashes for any reason - defense in
; depth alongside the agent's own internal retry logic.
Filename: "sc.exe"; Parameters: "failure RMMAgent reset= 86400 actions= restart/15000/restart/60000/restart/300000"; Flags: runhidden waituntilterminated

[UninstallRun]
Filename: "sc.exe"; Parameters: "stop RMMAgent"; Flags: runhidden waituntilterminated
Filename: "sc.exe"; Parameters: "delete RMMAgent"; Flags: runhidden waituntilterminated

[Code]
function GetComputerNameString(Param: string): string;
begin
  Result := GetEnv('COMPUTERNAME');
end;

procedure DeployScreenConnectClient;
var
  ResultCode: Integer;
  URL: string;
begin
  if '{#ScreenConnectDeployBaseURL}' = '' then
    Exit; // Not configured for this build — skip silently.

  { Session name matches the hostname, matching what the backend expects
    in Device.screenConnectSessionId so dashboard "Launch Session" resolves
    to the right machine. See backend/src/screenconnect/screenconnect.service.ts. }
  URL := '{#ScreenConnectDeployBaseURL}' + '&t=' + GetComputerNameString('');

  Exec('powershell.exe',
    '-NoProfile -Command "Invoke-WebRequest -Uri ''' + URL + ''' -OutFile $env:TEMP\SCClient.exe; ' +
    'Start-Process -FilePath $env:TEMP\SCClient.exe -ArgumentList ''/silent'' -Wait"',
    '', SW_HIDE, ewWaitUntilTerminated, ResultCode);
end;

procedure CurStepChanged(CurStep: TSetupStep);
begin
  if CurStep = ssPostInstall then
    DeployScreenConnectClient;
end;
