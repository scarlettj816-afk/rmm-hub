import { PrismaClient } from '@prisma/client';
import * as bcrypt from 'bcryptjs';
import { randomBytes } from 'crypto';

const prisma = new PrismaClient();

async function main() {
  const orgName = process.env.SEED_ORG_NAME ?? 'Default Org';
  const customerName = process.env.SEED_CUSTOMER_NAME ?? 'Default Customer';
  const adminEmail = process.env.SEED_ADMIN_EMAIL;
  const adminPassword = process.env.SEED_ADMIN_PASSWORD;

  if (!adminEmail || !adminPassword) {
    throw new Error(
      'Set SEED_ADMIN_EMAIL and SEED_ADMIN_PASSWORD before seeding. ' +
        'Refusing to create a default/guessable admin account.',
    );
  }
  if (adminPassword.length < 12) {
    throw new Error('SEED_ADMIN_PASSWORD must be at least 12 characters.');
  }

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

  console.log('Seed complete.');
  console.log(`Organization: ${org.name} (${org.id})`);
  console.log(`Customer:     ${customer.name} (${customer.id})`);
  console.log(`Admin login:  ${adminEmail}`);
  console.log('Install token (also usable via Download Agent in the UI):');
  console.log(token);
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
