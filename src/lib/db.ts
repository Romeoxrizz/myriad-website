import { Pool } from "pg";

// Server-only module: never import this from a browser script or a `use client` file.
declare global {
  // One shared pool per server process, kept across dev reloads.
  var __myriadPool: Pool | undefined;
}

export function getPool(): Pool {
  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) {
    throw new Error("DATABASE_URL is not set. Add it to the server environment.");
  }
  if (!globalThis.__myriadPool) {
    globalThis.__myriadPool = new Pool({ connectionString });
  }
  return globalThis.__myriadPool;
}
