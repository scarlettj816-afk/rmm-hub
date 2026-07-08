import { Injectable, NotFoundException } from '@nestjs/common';
import { mkdir, unlink, writeFile } from 'fs/promises';
import { existsSync, createReadStream } from 'fs';
import { join } from 'path';
import { randomUUID } from 'crypto';
import { PrismaService } from '../prisma.service';
import { AuditService } from '../audit/audit.service';

const STORAGE_ROOT = process.env.UPLOAD_STORAGE_DIR ?? join(process.cwd(), 'data-uploads');

@Injectable()
export class FilesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  async storeUpload(
    orgId: string,
    userId: string,
    original: { originalname: string; buffer: Buffer },
  ) {
    const orgDir = join(STORAGE_ROOT, orgId);
    if (!existsSync(orgDir)) await mkdir(orgDir, { recursive: true });

    const safeName = original.originalname.replace(/[^a-zA-Z0-9._-]/g, '_');
    const storedName = `${randomUUID()}-${safeName}`;
    const storagePath = join(orgDir, storedName);

    await writeFile(storagePath, original.buffer);

    const file = await this.prisma.uploadedFile.create({
      data: {
        organizationId: orgId,
        filename: original.originalname,
        storagePath,
        sizeBytes: original.buffer.length,
        uploadedByUserId: userId,
      },
    });

    await this.audit.log({
      organizationId: orgId,
      userId,
      action: 'file.upload',
      target: file.id,
      metadata: { filename: file.filename, sizeBytes: file.sizeBytes },
    });

    return file;
  }

  async list(orgId: string) {
    return this.prisma.uploadedFile.findMany({
      where: { organizationId: orgId },
      orderBy: { createdAt: 'desc' },
    });
  }

  async getOwned(orgId: string, fileId: string) {
    const file = await this.prisma.uploadedFile.findUnique({ where: { id: fileId } });
    if (!file || file.organizationId !== orgId) {
      throw new NotFoundException('File not found');
    }
    return file;
  }

  /** Used by the agent endpoint - authorization is by matching organization via the device's customer, not by user JWT. */
  async getForOrg(orgId: string, fileId: string) {
    const file = await this.prisma.uploadedFile.findUnique({ where: { id: fileId } });
    if (!file || file.organizationId !== orgId) {
      throw new NotFoundException('File not found');
    }
    return file;
  }

  streamFile(storagePath: string) {
    return createReadStream(storagePath);
  }

  async delete(orgId: string, fileId: string, userId: string) {
    const file = await this.getOwned(orgId, fileId);
    if (existsSync(file.storagePath)) await unlink(file.storagePath);
    await this.prisma.uploadedFile.delete({ where: { id: fileId } });
    await this.audit.log({
      organizationId: orgId,
      userId,
      action: 'file.delete',
      target: fileId,
      metadata: { filename: file.filename },
    });
  }
}
