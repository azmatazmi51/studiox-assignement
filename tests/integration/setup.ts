import "dotenv/config";

// These tests write. They must never reach the database the demo runs on.
const url = process.env.TEST_DATABASE_URL;
if (!url || url === process.env.DATABASE_URL) {
  throw new Error("Set TEST_DATABASE_URL to a separate database and run `npm run db:test:prepare`.");
}
process.env.DATABASE_URL = url;
