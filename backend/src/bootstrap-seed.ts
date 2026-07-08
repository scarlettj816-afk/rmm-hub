import { Logger } from '@nestjs/common';
import * as bcrypt from 'bcryptjs';
import { randomBytes } from 'crypto';
import { PrismaService } from './prisma.service';

const logger = new Logger('BootstrapSeed');

/**
 * Runs once, automatically, every time the backend starts. Safe to call on
 * every restart: it only ever creates data when zero organizations exist,
 * so a fresh volume gets a working admin account (and a first customer +
 * install token, ready to download an agent for) with no manual step, and
 * an already-seeded database is left untouched.
 */
export async function autoSeed(prisma: PrismaService): Promise<void> {
  const orgCount = await prisma.organization.count();
  if (orgCount > 0) {
    logger.log('Organization already exists - skipping first-run setup.');
    return;
  }

  const adminEmail = process.env.SEED_ADMIN_EMAIL;
  const adminPassword = process.env.SEED_ADMIN_PASSWORD;

  if (!adminEmail || !adminPassword) {
    logger.warn(
      'No organizations exist and SEED_ADMIN_EMAIL / SEED_ADMIN_PASSWORD ' +
        'are not set in .env. Set both and restart the backend ' +
        'to create your first login.',
    );
    return;
  }

  if (adminPassword.length < 12) {
    logger.error(
      'SEED_ADMIN_PASSWORD must be at least 12 characters. Fix it in .env ' +
        'and restart - refusing to create a weak admin account.',
    );
    return;
  }

  const orgName = process.env.SEED_ORG_NAME ?? 'My Company';
  const customerName = process.env.SEED_CUSTOMER_NAME ?? 'My First Customer';

  const org = await prisma.organization.create({ data: { name: orgName } });

  const passwordHash = await bcrypt.hash(adminPassword, 12);
  await prisma.user.create({
    data: { email: adminEmail, passwordHash, role: 'ADMIN', organizationId: org.id },
  });

  const customer = await prisma.customer.create({
    data: { organizationId: org.id, name: customerName },
  });

  const token = randomBytes(24).toString('hex');
  await prisma.agentToken.create({
    data: { customerId: customer.id, token, label: 'Default install token' },
  });

  logger.log('==============================================');
  logger.log('First-run setup complete.');
  logger.log(`Organization: ${org.name}`);
  logger.log(`Customer:     ${customer.name}`);
  logger.log(`Admin login:  ${adminEmail}`);
  logger.log('Log in at your dashboard URL with that email and the');
  logger.log('SEED_ADMIN_PASSWORD you set in .env. An install token for');
  logger.log(`"${customer.name}" is ready on the Agents page.`);
  logger.log('==============================================');
}
