import {
  Controller,
  Delete,
  Get,
  Param,
  Post,
  Req,
  Res,
  UploadedFile,
  UseGuards,
  UseInterceptors,
  BadRequestException,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import type { Response } from 'express';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { Roles } from '../auth/decorators/roles.decorator';
import { FilesService } from './files.service';

const MAX_UPLOAD_BYTES = 500 * 1024 * 1024; // 500MB - covers most installers

@UseGuards(JwtAuthGuard, RolesGuard)
@Controller('files')
export class FilesController {
  constructor(private readonly filesService: FilesService) {}

  @Roles('ADMIN', 'TECHNICIAN')
  @Post()
  @UseInterceptors(FileInterceptor('file', { limits: { fileSize: MAX_UPLOAD_BYTES } }))
  async upload(@Req() req: any, @UploadedFile() file?: Express.Multer.File) {
    if (!file) throw new BadRequestException('No file provided (field name must be "file")');
    return this.filesService.storeUpload(req.user.orgId, req.user.sub, {
      originalname: file.originalname,
      buffer: file.buffer,
    });
  }

  @Get()
  list(@Req() req: any) {
    return this.filesService.list(req.user.orgId);
  }

  @Get(':id/download')
  async download(@Req() req: any, @Param('id') id: string, @Res() res: Response) {
    const file = await this.filesService.getOwned(req.user.orgId, id);
    res.set({
      'Content-Type': 'application/octet-stream',
      'Content-Disposition': `attachment; filename="${file.filename}"`,
    });
    this.filesService.streamFile(file.storagePath).pipe(res);
  }

  @Roles('ADMIN')
  @Delete(':id')
  delete(@Req() req: any, @Param('id') id: string) {
    return this.filesService.delete(req.user.orgId, id, req.user.sub);
  }
}
