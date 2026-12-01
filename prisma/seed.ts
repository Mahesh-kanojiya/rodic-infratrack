import { prisma } from "@/lib/db";
import { seedDatabase } from "../src/modules/seed/seed.service";

async function main() {
  const reset = process.argv.includes("--reset");
  const result = await seedDatabase({ reset });
  console.log(result.message);
}

main()
  .catch((err) => {
    console.error("Seed failed:", err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
