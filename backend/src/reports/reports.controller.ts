import { Controller, Get, Req, Res, UseGuards } from '@nestjs/common';
import type { Response } from 'express';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { ReportsService } from './reports.service';

@UseGuards(JwtAuthGuard)
@Controller('reports')
export class ReportsController {
  constructor(private readonly reportsService: ReportsService) {}

  @Get('devices.csv')
  async devicesCsv(@Req() req: any, @Res() res: Response) {
    const csv = await this.reportsService.devicesCsv(req.user.orgId);
    res.set({ 'Content-Type': 'text/csv', 'Content-Disposition': 'attachment; filename="devices.csv"' });
    res.send(csv);
  }

  @Get('devices-health.pdf')
  async devicesHealthPdf(@Req() req: any, @Res() res: Response) {
    const pdf = await this.reportsService.devicesHealthPdf(req.user.orgId);
    res.set({
      'Content-Type': 'application/pdf',
      'Content-Disposition': 'attachment; filename="device-health-report.pdf"',
    });
    res.send(pdf);
  }

  @Get('alerts.csv')
  async alertsCsv(@Req() req: any, @Res() res: Response) {
    const csv = await this.reportsService.alertsCsv(req.user.orgId);
    res.set({ 'Content-Type': 'text/csv', 'Content-Disposition': 'attachment; filename="alerts.csv"' });
    res.send(csv);
  }
}
