import { Pool, type PoolClient } from "pg";

export type Row = Record<string, unknown>;

export type Queryable = {
  query(text: string, params?: unknown[]): Promise<{ rows: Row[] }>;
};

type PgliteDb = {
  query(text: string, params?: unknown[]): Promise<{ rows: Row[] }>;
  exec(sql: string): Promise<unknown>;
};

type Backend =
  | {
      kind: "pg";
      pool: Pool;
      exec(sql: string): Promise<void>;
    }
  | {
      kind: "pglite";
      db: PgliteDb;
      lock: Promise<unknown>;
      exec(sql: string): Promise<void>;
    };

const globalCache = globalThis as unknown as {
  __ccBackend?: Promise<Backend>;
  __ccInit?: Promise<void>;
};

async function createBackend(): Promise<Backend> {
  const url = process.env.DATABASE_URL?.trim();
  if (url) {
    const pool = new Pool({ connectionString: url, max: 5 });
    // Fail fast on a bad connection string during boot.
    const client = await pool.connect();
    client.release();
    return {
      kind: "pg",
      pool,
      async exec(sql) {
        await pool.query(sql);
      },
    };
  }

  const { PGlite } = await import("@electric-sql/pglite");
  const fs = await import("node:fs/promises");
  const path = await import("node:path");
  const dir = path.resolve(process.env.PGLITE_DIR?.trim() || path.join(process.cwd(), ".data", "pglite"));
  await fs.mkdir(dir, { recursive: true });
  const db = (await PGlite.create(dir)) as unknown as PgliteDb;
  return {
    kind: "pglite",
    db,
    lock: Promise.resolve(),
    async exec(sql) {
      await db.exec(sql);
    },
  };
}

export function backend(): Promise<Backend> {
  if (!globalCache.__ccBackend) {
    globalCache.__ccBackend = createBackend();
  }
  return globalCache.__ccBackend;
}

/**
 * Waits for schema + seed data. Safe to call on every request; the work runs once.
 */
export async function dbReady(): Promise<void> {
  if (!globalCache.__ccInit) {
    globalCache.__ccInit = (async () => {
      const { initDatabase } = await import("./init");
      await initDatabase();
    })();
  }
  return globalCache.__ccInit;
}

async function runQuery(text: string, params: unknown[]): Promise<Row[]> {
  const b = await backend();
  if (b.kind === "pg") {
    const res = await b.pool.query(text, params);
    return res.rows;
  }
  const res = await b.db.query(text, params);
  return res.rows;
}

export async function q(text: string, params: unknown[] = []): Promise<Row[]> {
  await dbReady();
  return runQuery(text, params);
}

/** For schema/bootstrap only: skips the dbReady gate so init cannot deadlock itself. */
export async function qRaw(text: string, params: unknown[] = []): Promise<Row[]> {
  return runQuery(text, params);
}

export async function q1(text: string, params: unknown[] = []): Promise<Row | null> {
  const rows = await q(text, params);
  return rows[0] ?? null;
}

/**
 * Serialisable read-modify-write transaction. Postgres uses a pooled client;
 * the embedded engine runs through a promise chain so requests cannot interleave.
 */
export async function withTx<T>(fn: (tx: Queryable) => Promise<T>): Promise<T> {
  await dbReady();
  const b = await backend();

  if (b.kind === "pg") {
    const client: PoolClient = await b.pool.connect();
    try {
      await client.query("BEGIN");
      const out = await fn(client);
      await client.query("COMMIT");
      return out;
    } catch (err) {
      try {
        await client.query("ROLLBACK");
      } catch {
        /* connection already gone */
      }
      throw err;
    } finally {
      client.release();
    }
  }

  const run = async (): Promise<T> => {
    await b.db.query("BEGIN");
    try {
      const out = await fn(b.db);
      await b.db.query("COMMIT");
      return out;
    } catch (err) {
      try {
        await b.db.query("ROLLBACK");
      } catch {
        /* ignore */
      }
      throw err;
    }
  };
  const next = b.lock.then(run, run);
  b.lock = next.then(
    () => undefined,
    () => undefined,
  );
  return next;
}

export function num(v: unknown): number {
  if (typeof v === "number") return v;
  if (typeof v === "bigint") return Number(v);
  if (typeof v === "string") return Number(v);
  return 0;
}

export function bool(v: unknown): boolean {
  return v === true || v === "t" || v === 1 || v === "1";
}

export function iso(v: unknown): string {
  if (!v) return "";
  if (v instanceof Date) return v.toISOString();
  return String(v);
}
