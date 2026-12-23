import type { TradeCatchEnvironment } from "./environment";

/**
 * Which deployment a database belongs to, recorded in the database itself.
 *
 * A connection string cannot prove this: the name of a host says nothing about
 * whose data it holds, and a staging Worker given the production DATABASE_URL
 * by mistake would look healthy. One row in mc_ops_meta answers it for every
 * process that connects. Only an operator writes it
 * (scripts/mark-database-environment.js); application code only reads it.
 */
export const DATABASE_ENVIRONMENT_KEY = "deployment_environment";

type Queryable = {
  query(text: string, params?: unknown[]): Promise<{ rows: unknown[] }>;
};

/** The recorded environment, or null when the database has not been labelled. */
export async function readDatabaseEnvironment(
  db: Queryable,
): Promise<TradeCatchEnvironment | null> {
  const result = await db.query(
    "SELECT value FROM mc_ops_meta WHERE key = $1",
    [DATABASE_ENVIRONMENT_KEY],
  );
  const value = (result.rows[0] as { value?: unknown } | undefined)?.value;
  return value === "production" ||
    value === "staging" ||
    value === "development"
    ? value
    : null;
}
