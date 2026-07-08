import { Controller, Get, Query, Req, Res, UseGuards, BadRequestException } from '@nestjs/common';
import type { Response } from 'express';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { InstallerService } from './installer.service';

@UseGuards(JwtAuthGuard)
@Controller('installer')
export class InstallerController {
  constructor(private readonly installerService: InstallerService) {}

  @Get('windows')
  async downloadWindows(
    @Req() req: any,
    @Res() res: Response,
    @Query('customerId') customerId?: string,
  ) {
    if (!customerId) {
      throw new BadRequestException('customerId query parameter is required');
    }
    const buffer = await this.installerService.buildCustomizedInstaller(
      req.user.orgId,
      customerId,
    );
    res.set({
      'Content-Type': 'application/octet-stream',
      'Content-Disposition': 'attachment; filename="rmm-agent-installer.exe"',
      'Content-Length': buffer.length,
    });
    res.send(buffer);
  }
}
