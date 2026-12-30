// Prints the SQL for any sign-in tables the migrations don't have yet. Run: npm run db:auth-sql
import { readdirSync, readFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { getMigrations } from "better-auth/db/migration";
import { authOptions } from "../lib/auth-options.ts";

const database = new DatabaseSync(":memory:");
for (const file of readdirSync("migrations").sort()) database.exec(readFileSync(`migrations/${file}`, "utf8"));
const site = "http://localhost:3000";
const { compileMigrations } = await getMigrations({ ...authOptions(site), secret: "only-used-to-work-out-the-tables", baseURL: site, database });
console.log(await compileMigrations());
