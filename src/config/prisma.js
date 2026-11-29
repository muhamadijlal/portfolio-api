import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '../../generated/prisma/client.ts';
import { loadEnv } from './env.js';

// Singleton: satu client (dan satu pool koneksi) per proses. Prisma 7 butuh driver adapter.
let client;

export function getPrisma() {
  if (!client) {
    const adapter = new PrismaPg({ connectionString: loadEnv().databaseUrl });
    client = new PrismaClient({ adapter });
  }
  return client;
}

export async function disconnectPrisma() {
  if (client) {
    await client.$disconnect();
    client = undefined;
  }
}
