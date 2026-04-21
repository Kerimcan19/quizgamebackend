import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient({
  log: ["error"], // sadece error log'ları göster
});

// Graceful shutdown
process.on("SIGINT", async () => {
  console.log("Shutting down gracefully...");
  await prisma.$disconnect();
  process.exit(0);
});

process.on("SIGTERM", async () => {
  console.log("Shutting down gracefully...");
  await prisma.$disconnect();
  process.exit(0);
});

export default prisma;