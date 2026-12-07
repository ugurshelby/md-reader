import postgres from "postgres";

declare global {
  var __readerPgSql: ReturnType<typeof postgres> | undefined;
}

function createClient() {
  const url = process.env.DATABASE_URL;
  if (!url) {
    throw new Error("DATABASE_URL environment variable is not configured.");
  }
  return postgres(url, {
    ssl: "require",
    prepare: false, // Required for Supabase Supavisor Transaction Pooler (port 6543)
    max: 5,
    idle_timeout: 20,
    connect_timeout: 10,
  });
}

export function getSql() {
  if (!globalThis.__readerPgSql) {
    globalThis.__readerPgSql = createClient();
  }
  return globalThis.__readerPgSql;
}
