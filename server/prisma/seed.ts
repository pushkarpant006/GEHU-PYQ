import 'dotenv/config';
import { PrismaClient } from '@prisma/client';
import { hashPassword } from '../src/auth';

const prisma = new PrismaClient();

async function main() {
  const username = process.env.ADMIN_USERNAME || 'pushkar006';
  const password = process.env.ADMIN_PASSWORD || 'pushkar@123';
  const passwordHash = hashPassword(password);

  await prisma.adminUser.upsert({
    where: { username },
    update: { passwordHash },
    create: { username, passwordHash },
  });

  console.log(`Seeded admin user: ${username}`);
}

main()
  .catch((err) => {
    console.error(err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
