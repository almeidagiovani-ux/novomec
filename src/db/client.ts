import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";

export function connect(url: string) {
  const sql = postgres(url, { max: 5 });
  return { sql, db: drizzle(sql) };
}

let connection: ReturnType<typeof connect> | undefined;

export function database() {
  if (!process.env.DATABASE_URL) throw new Error("Configure DATABASE_URL.");
  connection ??= connect(process.env.DATABASE_URL);
  return connection.db;
}
