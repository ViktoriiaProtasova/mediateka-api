import { execSync } from "node:child_process";
import { rmSync } from "node:fs";

const TEST_DATABASE_URL = "file:./test.db";

// The database and any journal files an interrupted run may have left.
const TEST_DATABASE_FILES = [
  "test.db",
  "test.db-journal",
  "test.db-wal",
  "test.db-shm",
];

export function setup(): void {
  for (const file of TEST_DATABASE_FILES) {
    rmSync(file, { force: true });
  }
  execSync("npx prisma migrate deploy", {
    stdio: "inherit",
    env: { ...process.env, DATABASE_URL: TEST_DATABASE_URL },
  });
}
