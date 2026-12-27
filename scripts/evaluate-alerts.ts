/** One-off alert evaluation, for an external scheduler: `npm run alerts:evaluate`. */
import "dotenv/config";
import { prisma } from "../src/lib/prisma";
import { evaluateCurrentPeriods } from "../src/services/alert.service";

evaluateCurrentPeriods()
  .then((result) => console.log(result))
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
