import { Injectable } from '@nestjs/common';
import PDFDocument from 'pdfkit';
import { PrismaService } from '../prisma.service';
import { toCsv } from './csv-util';

@Injectable()
export class ReportsService {
  constructor(private readonly prisma: PrismaService) {}

  private async deviceRows(orgId: string) {
    const devices = await this.prisma.device.findMany({
      where: { customer: { organizationId: orgId } },
      include: { customer: { select: { name: true } } },
      orderBy: { hostname: 'asc' },
    });
    return devices.map((d) => ({
      hostname: d.hostname,
      customer: d.customer.name,
      status: d.status,
      os: d.os,
      osVersion: d.osVersion,
      cpu: d.cpu,
      cpuUsagePct: d.cpuUsagePct,
      ramTotalMb: d.ramTotalMb,
      ramUsagePct: d.ramUsagePct,
      diskTotalGb: d.diskTotalGb,
      diskUsagePct: d.diskUsagePct,
      localIp: d.localIp,
      publicIp: d.publicIp,
      agentVersion: d.agentVersion,
      lastSeenAt: d.lastSeenAt?.toISOString() ?? '',
    }));
  }

  async devicesCsv(orgId: string): Promise<string> {
    const rows = await this.deviceRows(orgId);
    return toCsv(rows);
  }

  async devicesHealthPdf(orgId: string): Promise<Buffer> {
    const rows = await this.deviceRows(orgId);
    const doc = new PDFDocument({ margin: 40, size: 'A4', layout: 'landscape' });
    const chunks: Buffer[] = [];
    doc.on('data', (c) => chunks.push(c));

    doc.fontSize(18).text('Device Health Report', { align: 'left' });
    doc.fontSize(10).fillColor('#666').text(new Date().toLocaleString());
    doc.moveDown();

    const headers = ['Hostname', 'Customer', 'Status', 'OS', 'CPU %', 'RAM %', 'Disk %', 'Last Seen'];
    const colWidths = [110, 110, 70, 140, 60, 60, 60, 140];
    let y = doc.y;
    doc.fontSize(9).fillColor('#000');
    headers.forEach((h, i) => {
      const x = 40 + colWidths.slice(0, i).reduce((a, b) => a + b, 0);
      doc.text(h, x, y, { width: colWidths[i], continued: false });
    });
    y += 16;
    doc.moveTo(40, y).lineTo(760, y).strokeColor('#ccc').stroke();
    y += 4;

    for (const row of rows) {
      if (y > 520) {
        doc.addPage({ margin: 40, size: 'A4', layout: 'landscape' });
        y = 40;
      }
      const values = [
        row.hostname,
        row.customer,
        row.status,
        `${row.os ?? ''} ${row.osVersion ?? ''}`.trim(),
        row.cpuUsagePct != null ? row.cpuUsagePct.toFixed(0) : '-',
        row.ramUsagePct != null ? row.ramUsagePct.toFixed(0) : '-',
        row.diskUsagePct != null ? row.diskUsagePct.toFixed(0) : '-',
        row.lastSeenAt ? new Date(row.lastSeenAt).toLocaleString() : 'Never',
      ];
      values.forEach((v, i) => {
        const x = 40 + colWidths.slice(0, i).reduce((a, b) => a + b, 0);
        doc.text(String(v), x, y, { width: colWidths[i] });
      });
      y += 16;
    }

    doc.end();
    return new Promise((resolve) => {
      doc.on('end', () => resolve(Buffer.concat(chunks)));
    });
  }

  async alertsCsv(orgId: string): Promise<string> {
    const alerts = await this.prisma.alert.findMany({
      where: { device: { customer: { organizationId: orgId } } },
      include: { device: { select: { hostname: true } } },
      orderBy: { createdAt: 'desc' },
    });
    const rows = alerts.map((a) => ({
      hostname: a.device.hostname,
      type: a.type,
      severity: a.severity,
      status: a.status,
      message: a.message,
      createdAt: a.createdAt.toISOString(),
      resolvedAt: a.resolvedAt?.toISOString() ?? '',
    }));
    if (rows.length === 0) return '';
    return toCsv(rows);
  }
}
