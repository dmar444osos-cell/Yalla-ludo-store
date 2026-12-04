// Run once after applying migrations: node scripts/SETUP_ADMIN.mjs
// Set CLOUDFLARE_ACCOUNT_ID and CLOUDFLARE_API_TOKEN in your shell.
// This script prints a SQL statement; run it with `wrangler d1 execute`.
import { createHash } from "node:crypto";
import { writeFileSync } from "node:fs";
const username = process.argv[2];
const password = process.argv[3];
if (!username || !password || password.length < 12) {
  console.error("Usage: node scripts/SETUP_ADMIN.mjs <username> <password-at-least-12-chars>");
  process.exit(1);
}
const hash = createHash("sha256").update(password).digest("hex");
const sql = `INSERT INTO admins(username,password_hash) VALUES('${username.replaceAll("'","''")}','${hash}');`;
writeFileSync("admin-init.sql", sql);
console.log("Created admin-init.sql. Run: npx wrangler d1 execute yalla-ludo-store-db --remote --file=admin-init.sql");
console.log("Delete admin-init.sql after successful setup. Do not share the password.");
