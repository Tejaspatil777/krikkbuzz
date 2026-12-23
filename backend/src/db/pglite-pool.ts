import { PGlite } from '@electric-sql/pglite'
import type { Pool, PoolClient, QueryConfig, QueryResult, QueryResultRow } from 'pg'

function normalizeArgs(
  sqlOrConfig: string | QueryConfig,
  params?: unknown[],
): { text: string; values: unknown[] } {
  if (typeof sqlOrConfig === 'string') {
    return { text: sqlOrConfig, values: params ?? [] }
  }
  return { text: sqlOrConfig.text, values: sqlOrConfig.values ?? [] }
}

/**
 * Lightweight pg.Pool-compatible wrapper around PGlite (real PostgreSQL WASM)
 * for local development and integration tests when no external Postgres daemon
 * is running. Serializes `connect()` clients so concurrent transactions never
 * interleave BEGIN/COMMIT.
 */
export function createPglitePool(dataDir?: string): Pool {
  const db = dataDir ? new PGlite(dataDir) : new PGlite()
  let lockChain: Promise<void> = Promise.resolve()

  async function runQuery<R extends QueryResultRow = QueryResultRow>(
    sqlOrConfig: string | QueryConfig,
    params?: unknown[],
  ): Promise<QueryResult<R>> {
    const { text, values } = normalizeArgs(sqlOrConfig, params)
    // Strip pgcrypto extension line (Node generates UUIDs via crypto.randomUUID()).
    const cleaned = text.replace(/create\s+extension\s+if\s+not\s+exists\s+pgcrypto\s*;/gi, '').trim()
    if (!cleaned) {
      return {
        rows: [],
        rowCount: 0,
        command: '',
        oid: 0,
        fields: [],
      }
    }

    const hasMultipleStatements = values.length === 0 && cleaned.includes(';') && cleaned.split(';').filter((s) => s.trim().length > 0).length > 1
    if (hasMultipleStatements) {
      await db.exec(cleaned)
      return {
        rows: [],
        rowCount: 0,
        command: 'EXEC',
        oid: 0,
        fields: [],
      }
    }

    const res = await db.query<R>(cleaned, values)
    const rowCount = res.rows.length > 0 ? res.rows.length : (res.affectedRows ?? 0)
    return {
      rows: res.rows,
      rowCount,
      command: '',
      oid: 0,
      fields: res.fields.map((f) => ({
        name: f.name,
        tableID: 0,
        columnID: 0,
        dataTypeID: f.dataTypeID,
        dataTypeSize: 0,
        dataTypeModifier: -1,
        format: 'text',
      })),
    }
  }

  const poolLike = {
    query: (sqlOrConfig: string | QueryConfig, params?: unknown[]) =>
      runQuery(sqlOrConfig, params),
    connect: async (): Promise<PoolClient> => {
      let releaseLock!: () => void
      const prev = lockChain
      lockChain = new Promise<void>((resolve) => {
        releaseLock = resolve
      })
      await prev

      let released = false
      const client = {
        query: (sqlOrConfig: string | QueryConfig, params?: unknown[]) =>
          runQuery(sqlOrConfig, params),
        release: () => {
          if (released) return
          released = true
          releaseLock()
        },
      }
      return client as unknown as PoolClient
    },
    end: async () => {
      await db.close()
    },
  }

  return poolLike as unknown as Pool
}
