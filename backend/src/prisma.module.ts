import { Global, Module } from '@nestjs/common';
import { PrismaService } from './prisma.service';

// @Global() means any module can inject PrismaService without importing
// this module explicitly, and — the important part — there is exactly ONE
// PrismaClient (one connection pool) for the whole app, not one per feature
// module. Previously PrismaService was listed in four separate modules'
// `providers` arrays, which made Nest instantiate four independent clients.
@Global()
@Module({
  providers: [PrismaService],
  exports: [PrismaService],
})
export class PrismaModule {}
