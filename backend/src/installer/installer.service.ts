import {
  Injectable,
  InternalServerErrorException,
  NotFoundException,
} from '@nestjs/common';
import { readFile } from 'fs/promises';
import { existsSync } from 'fs';
import { join } from 'path';
import { PrismaService } from '../prisma.service';

// Must exactly match the placeholder baked into agent/main.go
// (see the InstallTokenPlaceholder constant). Fixed-length so byte
// substitution doesn't shift anything else in the binary.
const PLACEHOLDER = 'RMM_INSTALL_TOKEN_PLACEHOLDER__' + '0'.repeat(32);

@Injectable()
export class InstallerService {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * Returns a customized copy of the pre-built Windows installer with the
   * given customer's most recent active install token embedded, via binary
   * find-and-replace of a fixed-length placeholder. The prebuilt EXE itself
   * comes from CI (agent/main.go + agent/installer.iss) - see agent/README.md.
   */
  async buildCustomizedInstaller(orgId: string, customerId: string): Promise<Buffer> {
    const customer = await this.prisma.customer.findUnique({ where: { id: customerId } });
    if (!customer || customer.organizationId !== orgId) {
      throw new NotFoundException('Customer not found');
    }

    const agentToken = await this.prisma.agentToken.findFirst({
      where: { customerId, revoked: false },
      orderBy: { createdAt: 'desc' },
    });

    if (!agentToken) {
      throw new NotFoundException(
        'No active install token for this customer. Create one on the Agents page first.',
      );
    }

    const binPath = join(process.cwd(), 'dist-agent', 'rmm-agent-installer.exe');

    if (!existsSync(binPath)) {
      throw new InternalServerErrorException(
        'Prebuilt agent installer not found on server. Build agent/main.go with ' +
          'agent/installer.iss and place the output at ' +
          'backend/dist-agent/rmm-agent-installer.exe (see agent/README.md).',
      );
    }

    const original = await readFile(binPath);
    const token = agentToken.token.padEnd(PLACEHOLDER.length, '\0');
    if (token.length !== PLACEHOLDER.length) {
      throw new InternalServerErrorException(
        'Install token does not fit the reserved placeholder length.',
      );
    }

    const placeholderBuf = Buffer.from(PLACEHOLDER, 'utf8');
    const tokenBuf = Buffer.from(token, 'utf8');
    const idx = original.indexOf(placeholderBuf);

    if (idx === -1) {
      throw new InternalServerErrorException(
        'Placeholder not found in prebuilt binary - rebuild the agent from the ' +
          'current agent/main.go.',
      );
    }

    const patched = Buffer.from(original);
    tokenBuf.copy(patched, idx);
    return patched;
  }
}
