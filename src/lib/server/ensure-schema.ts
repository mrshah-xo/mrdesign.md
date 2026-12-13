// ============================================================
// Self-healing schema baseline.
//
// MrDesign.md ships schema changes (new models/tables) together with
// code, but `prisma db push` is a manual step that is easy to forget
// for the production database - exactly what happened when the
// `DesignTheme` table was added: deploys started 500-ing with
// "The table `public.DesignTheme` does not exist in the current
// database" while the local SQLite file was fine.
//
// `ensureSchema()` applies an idempotent CREATE TABLE IF NOT EXISTS
// baseline for every model. It is safe to run on every server boot
// (dev server, standalone server, and each Vercel serverless cold
// start via src/instrumentation.ts): already-up-to-date databases
// skip all statements in a few milliseconds.
//
// The DDL is valid on both engines:
//   - TEXT / INTEGER exist on both
//   - DateTime columns are declared DATETIME - what `prisma db push`
//     emits for SQLite. Postgres accepts DATETIME as a synonym for
//     TIMESTAMP. The reverse is NOT true: a SQLite column declared
//     DATETIME stores fine but Prisma's query engine refuses to
//     READ it back (P2023 "Value DATETIME not supported") - every
//     select/create on such a table 500s. Learned on OwnerBilling.
//   - quoted identifiers, table constraints, and
//     CREATE INDEX IF NOT EXISTS work on both engines
//
// Ordering invariant (this broke once - see below): statements run in
// three phases, tables -> additive column migrations -> indexes. Every
// index lives in INDEX_DDL and runs AFTER COLUMN_MIGRATIONS, because an
// index over a column that only the migrations add (Project.ownerToken)
// would otherwise be created before that column exists. SQLite 3.35+
// shrugs that off; Postgres validates indexed columns at CREATE INDEX
// time, aborts the whole baseline with "column ... does not exist", and
// left older Postgres databases permanently un-healed - every create
// 500-ed with P2022 because ensureSchema could never finish.
// ============================================================

import { Prisma } from '@prisma/client';
import { db } from '@/lib/db';

const DDL: string[] = [
  // Fresh databases get the complete Project shape immediately -
  // ownerToken/shareToken included. Older databases skip this (the
  // table exists) and pick the columns up from COLUMN_MIGRATIONS below.
  `CREATE TABLE IF NOT EXISTS "Project" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "name" TEXT NOT NULL,
    "description" TEXT NOT NULL DEFAULT '',
    "logoData" TEXT NOT NULL,
    "logoMime" TEXT NOT NULL DEFAULT 'image/png',
    "status" TEXT NOT NULL DEFAULT 'uploaded',
    "ownerToken" TEXT,
    "shareToken" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
  )`,
  `CREATE TABLE IF NOT EXISTS "LogoAnalysis" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "projectId" TEXT NOT NULL,
    "palette" TEXT NOT NULL,
    "styleTags" TEXT NOT NULL,
    "mood" TEXT NOT NULL,
    "temperature" TEXT NOT NULL,
    "industry" TEXT NOT NULL,
    "audienceGuess" TEXT NOT NULL,
    "trustSignals" TEXT NOT NULL,
    "description" TEXT NOT NULL,
    "backgroundSuggestion" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "LogoAnalysis_projectId_key" UNIQUE ("projectId")
  )`,
  `CREATE TABLE IF NOT EXISTS "AudienceProfile" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "projectId" TEXT NOT NULL,
    "category" TEXT NOT NULL,
    "categoryLabel" TEXT NOT NULL,
    "audienceDesc" TEXT NOT NULL,
    "platform" TEXT NOT NULL,
    "monetization" TEXT NOT NULL,
    "trustNeed" TEXT NOT NULL,
    "notes" TEXT NOT NULL DEFAULT '',
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "AudienceProfile_projectId_key" UNIQUE ("projectId")
  )`,
  `CREATE TABLE IF NOT EXISTS "ResearchReport" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "projectId" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'needs_review',
    "sections" TEXT NOT NULL,
    "sources" TEXT NOT NULL,
    "reviewedAt" DATETIME,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "ResearchReport_projectId_key" UNIQUE ("projectId")
  )`,
  `CREATE TABLE IF NOT EXISTS "DesignSpec" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "projectId" TEXT NOT NULL,
    "tokens" TEXT NOT NULL,
    "markdown" TEXT NOT NULL,
    "matchScore" INTEGER NOT NULL,
    "logoFeedback" TEXT NOT NULL,
    "changes" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "DesignSpec_projectId_key" UNIQUE ("projectId")
  )`,
  `CREATE TABLE IF NOT EXISTS "DesignTheme" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "projectId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "reason" TEXT NOT NULL,
    "score" INTEGER NOT NULL DEFAULT 0,
    "tokens" TEXT NOT NULL,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
  )`,
  `CREATE INDEX IF NOT EXISTS "DesignTheme_projectId_idx" ON "DesignTheme"("projectId")`,
  `CREATE TABLE IF NOT EXISTS "TemplateStat" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "slug" TEXT NOT NULL,
    "installs" INTEGER NOT NULL DEFAULT 0,
    "saves" INTEGER NOT NULL DEFAULT 0,
    "updatedAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "TemplateStat_slug_key" UNIQUE ("slug")
  )`,
  `CREATE TABLE IF NOT EXISTS "GenerationJob" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "kind" TEXT NOT NULL,
    "projectId" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'running',
    "progress" TEXT,
    "error" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
  )`,
  `CREATE INDEX IF NOT EXISTS "GenerationJob_projectId_kind_idx" ON "GenerationJob"("projectId", "kind")`,
  `CREATE TABLE IF NOT EXISTS "DesignVersion" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "projectId" TEXT NOT NULL,
    "label" TEXT NOT NULL DEFAULT 'baseline',
    "tokens" TEXT NOT NULL,
    "markdown" TEXT NOT NULL,
    "changes" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
  )`,
  // Monetization state per anonymous owner (plans.ts). Fresh databases
  // get the complete shape immediately - the unique licenseKey index
  // lives in INDEX_DDL so existing databases pick it up in phase 3.
  `CREATE TABLE IF NOT EXISTS "OwnerBilling" (
    "ownerToken" TEXT NOT NULL PRIMARY KEY,
    "plan" TEXT NOT NULL DEFAULT 'free',
    "licenseKey" TEXT,
    "licensePlan" TEXT,
    "activatedAt" DATETIME,
    "monthStamp" TEXT NOT NULL DEFAULT '',
    "projectsUsed" INTEGER NOT NULL DEFAULT 0,
    "exportsUsed" INTEGER NOT NULL DEFAULT 0,
    "stripeCustomerId" TEXT,
    "updatedAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
  )`,
  `CREATE INDEX IF NOT EXISTS "DesignVersion_projectId_createdAt_idx" ON "DesignVersion"("projectId", "createdAt")`,
];

// Indexes run strictly after COLUMN_MIGRATIONS: every indexed column is
// guaranteed to exist on every engine. Project_ownerToken_idx covers the
// per-caller listing filter; Project_shareToken_key mirrors the @unique
// in schema.prisma (NULLs are allowed multiple times on both engines, so
// unshared projects coexist fine).
const INDEX_DDL: string[] = [
  `CREATE INDEX IF NOT EXISTS "Project_ownerToken_idx" ON "Project"("ownerToken")`,
  `CREATE UNIQUE INDEX IF NOT EXISTS "Project_shareToken_key" ON "Project"("shareToken")`,
  // License-key lookup for API identity (owner.ts): a Bearer MRD-... key
  // maps to the owner token it was activated with. Nullable column -
  // multiple NULLs are allowed on both engines, like Project.shareToken.
  `CREATE UNIQUE INDEX IF NOT EXISTS "OwnerBilling_licenseKey_key" ON "OwnerBilling"("licenseKey")`,
];

// Column migrations - `CREATE TABLE IF NOT EXISTS` cannot add columns to
// tables that already exist, so any column added to a shipped model after
// the first deploy needs an explicit additive ALTER here. Exactly what
// happened when `LogoAnalysis.backgroundSuggestion` shipped: older DBs
// kept the old shape and every project open 500-ed with P2022 ("The
// column `LogoAnalysis.backgroundSuggestion` does not exist in the
// current database").
const COLUMN_MIGRATIONS: Array<{ table: string; column: string; ddl: string }> = [
  {
    table: 'LogoAnalysis',
    column: 'backgroundSuggestion',
    // Nullable TEXT, matching `String?` in schema.prisma. Valid DDL on
    // both SQLite and Postgres.
    ddl: `ALTER TABLE "LogoAnalysis" ADD COLUMN "backgroundSuggestion" TEXT`,
  },
  {
    table: 'DesignSpec',
    column: 'changes',
    // Nullable TEXT, matching `String?` - the unslop / pro-ui refine-pass
    // changelog. Databases created before the refine-passes commit kept
    // the old shape and every project open 500-ed with P2022 ("The
    // column `DesignSpec.changes` does not exist in the current
    // database").
    ddl: `ALTER TABLE "DesignSpec" ADD COLUMN "changes" TEXT`,
  },
  {
    table: 'Project',
    column: 'ownerToken',
    // Anonymous per-browser ownership (see src/lib/server/owner.ts).
    // Nullable: pre-ownership rows belong to no one and stay invisible.
    ddl: `ALTER TABLE "Project" ADD COLUMN "ownerToken" TEXT`,
  },
  {
    table: 'Project',
    column: 'shareToken',
    // Public read-only share token. UNIQUE both in this DDL and in
    // schema.prisma; older databases get the column + index additively.
    ddl: `ALTER TABLE "Project" ADD COLUMN "shareToken" TEXT`,
  },
];

// ---------- Dialect awareness ----------
//
// The baseline ships to two engines: local/dev runs SQLite
// (DATABASE_URL=file:...) and production runs Postgres. Column
// introspection is engine-specific:
//   - SQLite exposes table info through the pragma_table_info
//     table-valued function (SQLite-only).
//   - Postgres exposes it through information_schema.columns.
// Try the SQLite probe first; when it errors (on Postgres: SQLSTATE
// 42883, "function pragma_table_info(unknown) does not exist") fall
// through to information_schema. No dialect memoization: ensureSchema
// runs once per server instance, and a transient probe failure must
// never poison a cached wrong dialect.

/**
 * True when `column` exists in `table` on the active engine.
 * Identifiers are interpolated from our own COLUMN_MIGRATIONS
 * constants (never user input), so quoting inline is safe.
 */
async function columnExists(table: string, column: string): Promise<boolean> {
  try {
    const rows = await db.$queryRawUnsafe<Array<{ name: string }>>(
      `SELECT name FROM pragma_table_info('${table}')`,
    );
    return rows.some((r) => r.name === column);
  } catch {
    // Not SQLite (or SQLite probe failed transiently) - try the
    // Postgres catalog. If this also fails the error propagates and
    // the memo reset in ensureSchema lets a later call retry.
    const rows = await db.$queryRawUnsafe<Array<{ column_name: string }>>(
      `SELECT column_name FROM information_schema.columns
       WHERE table_schema = current_schema() AND table_name = '${table}' AND column_name = '${column}'`,
    );
    return rows.length > 0;
  }
}

let schemaPromise: Promise<void> | null = null;

/**
 * Apply the baseline schema exactly once per server instance.
 * If the first attempt fails the memo is reset, so a later call retries.
 */
export function ensureSchema(): Promise<void> {
  if (!schemaPromise) {
    schemaPromise = (async () => {
      // Phase 1: tables (baseline shape already includes every column on
      // fresh databases; older databases keep their shape for now).
      for (const stmt of DDL) {
        await db.$executeRawUnsafe(stmt);
      }
      // Phase 2: additive column migrations - skip the ones already applied.
      for (const mig of COLUMN_MIGRATIONS) {
        if (await columnExists(mig.table, mig.column)) continue;
        await db.$executeRawUnsafe(mig.ddl);
      }
      // Phase 3: indexes - only after phase 2, so a migrated column can
      // never be referenced before it exists (Postgres aborts otherwise).
      for (const stmt of INDEX_DDL) {
        await db.$executeRawUnsafe(stmt);
      }
    })().catch((err) => {
      schemaPromise = null;
      throw err;
    });
  }
  return schemaPromise;
}

/** Prisma error code P2021 = "table does not exist in the current database". */
export function isMissingTableError(err: unknown): boolean {
  return (
    err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2021'
  );
}

/** Prisma error code P2022 = "column does not exist in the current database". */
export function isMissingColumnError(err: unknown): boolean {
  return (
    err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2022'
  );
}

/**
 * Run a Prisma query; if the database predates one of our tables or
 * columns (fresh provider DB, forgotten `db push`), apply the baseline
 * schema and replay the query once before giving up.
 */
export async function withSchemaRetry<T>(fn: () => Promise<T>): Promise<T> {
  try {
    return await fn();
  } catch (err) {
    if (isMissingTableError(err) || isMissingColumnError(err)) {
      await ensureSchema();
      return await fn();
    }
    throw err;
  }
}
