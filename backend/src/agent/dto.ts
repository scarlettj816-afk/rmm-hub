import { IsInt, IsNumber, IsOptional, IsString, MaxLength, Min } from 'class-validator';

export class RegisterAgentDto {
  @IsString()
  @MaxLength(200)
  installToken!: string;

  @IsString()
  @MaxLength(255)
  hostname!: string;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  os?: string;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  osVersion?: string;

  @IsOptional()
  @IsString()
  @MaxLength(64)
  macAddress?: string;
}

export class HeartbeatDto {
  @IsOptional() @IsString() @MaxLength(255)
  loggedInUser?: string;

  @IsOptional() @IsString() @MaxLength(100)
  cpu?: string;

  @IsOptional() @IsNumber() @Min(0)
  cpuUsagePct?: number;

  @IsOptional() @IsInt() @Min(0)
  ramTotalMb?: number;

  @IsOptional() @IsNumber() @Min(0)
  ramUsagePct?: number;

  @IsOptional() @IsNumber() @Min(0)
  diskTotalGb?: number;

  @IsOptional() @IsNumber() @Min(0)
  diskUsagePct?: number;

  @IsOptional() @IsString() @MaxLength(64)
  localIp?: string;

  @IsOptional() @IsString() @MaxLength(64)
  publicIp?: string;

  @IsOptional() @IsInt() @Min(0)
  uptimeSeconds?: number;

  @IsOptional() @IsString() @MaxLength(100)
  windowsUpdateStatus?: string;

  @IsOptional() @IsString() @MaxLength(32)
  agentVersion?: string;

  @IsOptional() @IsString() @MaxLength(255)
  screenConnectSessionId?: string;
}

export class CommandResultDto {
  @IsString() @MaxLength(500_000)
  output!: string;

  @IsInt()
  exitCode!: number;
}
