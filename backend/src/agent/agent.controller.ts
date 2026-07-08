import {
  Body,
  Controller,
  Get,
  Headers,
  Param,
  Post,
  Res,
  UnauthorizedException,
} from '@nestjs/common';
import type { Response } from 'express';
import { Throttle } from '@nestjs/throttler';
import { AgentService } from './agent.service';
import { FilesService } from '../files/files.service';
import { RegisterAgentDto, HeartbeatDto, CommandResultDto } from './dto';

@Controller('agent')
export class AgentController {
  constructor(
    private readonly agentService: AgentService,
    private readonly filesService: FilesService,
  ) {}

  // Called once, at install time, using the customer-specific install token
  // embedded into the installer package.
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  @Post('register')
  register(@Body() dto: RegisterAgentDto) {
    return this.agentService.register(dto);
  }

  // Called every ~30s by the running agent using its own per-device API key.
  @Post('heartbeat')
  heartbeat(@Headers('x-api-key') apiKey: string, @Body() dto: HeartbeatDto) {
    if (!apiKey) {
      throw new UnauthorizedException('Missing X-Api-Key header');
    }
    return this.agentService.heartbeat(apiKey, dto);
  }

  // Polled by the agent every heartbeat cycle. Returns null if nothing queued.
  @Get('commands/next')
  nextCommand(@Headers('x-api-key') apiKey: string) {
    if (!apiKey) throw new UnauthorizedException('Missing X-Api-Key header');
    return this.agentService.nextCommand(apiKey);
  }

  @Post('commands/:id/result')
  submitResult(
    @Headers('x-api-key') apiKey: string,
    @Param('id') id: string,
    @Body() dto: CommandResultDto,
  ) {
    if (!apiKey) throw new UnauthorizedException('Missing X-Api-Key header');
    return this.agentService.submitResult(apiKey, id, dto);
  }

  // Used by software deployment: the agent downloads an uploaded installer
  // through this device-authenticated endpoint rather than the technician's
  // JWT-protected /files endpoint, since the agent has no user session.
  @Get('files/:id')
  async downloadFile(
    @Headers('x-api-key') apiKey: string,
    @Param('id') id: string,
    @Res() res: Response,
  ) {
    if (!apiKey) throw new UnauthorizedException('Missing X-Api-Key header');
    const orgId = await this.agentService.resolveOrgIdForDevice(apiKey);
    const file = await this.filesService.getForOrg(orgId, id);
    res.set({
      'Content-Type': 'application/octet-stream',
      'Content-Disposition': `attachment; filename="${file.filename}"`,
    });
    this.filesService.streamFile(file.storagePath).pipe(res);
  }
}
