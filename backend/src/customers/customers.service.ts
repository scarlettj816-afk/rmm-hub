import { Injectable, NotFoundException } from '@nestjs/common';
import { randomBytes } from 'crypto';
import { PrismaService } from '../prisma.service';
import { AuditService } from '../audit/audit.service';
import { CreateCustomerDto, CreateAgentTokenDto } from './dto';

@Injectable()
export class CustomersService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  async list(orgId: string) {
    const customers = await this.prisma.customer.findMany({
      where: { organizationId: orgId },
      orderBy: { name: 'asc' },
      include: { _count: { select: { devices: true } } },
    });
    return customers.map((c) => ({
      id: c.id,
      name: c.name,
      createdAt: c.createdAt,
      deviceCount: c._count.devices,
    }));
  }

  private async getOwned(orgId: string, customerId: string) {
    const customer = await this.prisma.customer.findUnique({
      where: { id: customerId },
    });
    if (!customer || customer.organizationId !== orgId) {
      throw new NotFoundException('Customer not found');
    }
    return customer;
  }

  async create(orgId: string, dto: CreateCustomerDto, userId: string) {
    const customer = await this.prisma.customer.create({
      data: { organizationId: orgId, name: dto.name },
    });
    await this.audit.log({
      organizationId: orgId,
      userId,
      action: 'customer.create',
      target: customer.id,
      metadata: { name: customer.name },
    });
    return customer;
  }

  async listTokens(orgId: string, customerId: string) {
    await this.getOwned(orgId, customerId);
    return this.prisma.agentToken.findMany({
      where: { customerId },
      orderBy: { createdAt: 'desc' },
    });
  }

  async createToken(
    orgId: string,
    customerId: string,
    dto: CreateAgentTokenDto,
    userId: string,
  ) {
    await this.getOwned(orgId, customerId);
    const token = randomBytes(24).toString('hex');
    const created = await this.prisma.agentToken.create({
      data: { customerId, token, label: dto.label ?? 'Install token' },
    });
    await this.audit.log({
      organizationId: orgId,
      userId,
      action: 'agent_token.create',
      target: created.id,
      metadata: { customerId, label: created.label },
    });
    return created;
  }

  async revokeToken(
    orgId: string,
    customerId: string,
    tokenId: string,
    userId: string,
  ) {
    await this.getOwned(orgId, customerId);
    const token = await this.prisma.agentToken.findUnique({
      where: { id: tokenId },
    });
    if (!token || token.customerId !== customerId) {
      throw new NotFoundException('Install token not found');
    }
    const updated = await this.prisma.agentToken.update({
      where: { id: tokenId },
      data: { revoked: true },
    });
    await this.audit.log({
      organizationId: orgId,
      userId,
      action: 'agent_token.revoke',
      target: tokenId,
      metadata: { customerId },
    });
    return updated;
  }
}
