import { PrismaClient } from "@prisma/client";

const globalForPrisma = globalThis as unknown as {
  prisma: PrismaClient | undefined;
};

export const prisma =
  globalForPrisma.prisma ??
  new PrismaClient({
    log: process.env.NODE_ENV === "development" ? ["error", "warn"] : ["error"],
  });

if (process.env.NODE_ENV !== "production") {
  globalForPrisma.prisma = prisma;
}

export const TX_OPTIONS = {
  maxWait: 10000,
  timeout: 20000,
} as const;

export type PrismaTx = Parameters<Parameters<typeof prisma.$transaction>[0]>[0];

export function runTx<T>(fn: (tx: PrismaTx) => Promise<T>): Promise<T> {
  return prisma.$transaction(fn, TX_OPTIONS);
}
