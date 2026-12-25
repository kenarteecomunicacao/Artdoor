import 'dotenv/config';
import { Pool, type PoolClient } from 'pg';
import bcrypt from 'bcryptjs';
import fs from 'node:fs';
import path from 'node:path';
import { db as sqliteDb, initDatabase as initSqlite } from './db.js';

export const isPostgres = Boolean(process.env.DATABASE_URL && process.env.DATABASE_URL.trim());

let pool: Pool | null = null;

if (isPostgres) {
  pool = new Pool({
    connectionString: process.env.DATABASE_URL,
    ssl: { rejectUnauthorized: false },
    max: 10,
  });
}

function toPgSql(sql: string): string {
  let idx = 0;
  return sql
    .replace(/\?/g, () => `$${++idx}`)
    .replace(/datetime\('now',\s*'localtime'\)/gi, "to_char(NOW() AT TIME ZONE 'America/Bahia', 'YYYY-MM-DD HH24:MI:SS')")
    .replace(/datetime\('now'\)/gi, 'NOW()')
    .replace(/\bLIKE\b/g, 'ILIKE');
}

export async function initAppDatabase(): Promise<void> {
  if (isPostgres && pool) {
    const schemaPath = path.resolve(process.cwd(), 'supabase', 'schema.sql');
    const mobileSchemaPath = path.resolve(process.cwd(), 'supabase', 'schema_mobile.sql');
    await pool.query(fs.readFileSync(schemaPath, 'utf8'));
    if (fs.existsSync(mobileSchemaPath)) {
      await pool.query(fs.readFileSync(mobileSchemaPath, 'utf8'));
    }
    await pool.query(
      `ALTER TABLE jogadores ADD COLUMN IF NOT EXISTS notif_prefs_json TEXT NOT NULL DEFAULT '{"obras_proximas":true,"autores_completos":false,"rodadas_premios":true,"quizzes_pesquisas":true}'`
    );
    // Garante jogador de demonstração no Supabase para teste imediato do App Mobile
    const existeJog = await pool.query("SELECT id FROM jogadores WHERE lower(email) = 'jogador@artdoor.com.br'");
    if (existeJog.rowCount === 0) {
      const cidadeRes = await pool.query('SELECT id FROM cidades ORDER BY id ASC LIMIT 1');
      const cidadeId = cidadeRes.rows[0]?.id ?? null;
      const hash = bcrypt.hashSync('artdoor2026', 10);
      await pool.query(
        `INSERT INTO jogadores (nome, email, senha_hash, cidade_id, faixa_etaria, bairro)
         VALUES ($1, $2, $3, $4, $5, $6) ON CONFLICT (email) DO NOTHING`,
        ['Camila Souza', 'jogador@artdoor.com.br', hash, cidadeId, '25-34', 'Barra']
      );
    }
    console.log('Conectado ao Supabase (PostgreSQL + PostGIS + tabelas Mobile) com sucesso!');
  } else {
    initSqlite();
    console.log('Rodando em modo local (SQLite). Defina DATABASE_URL no .env para usar o Supabase.');
  }
}

export interface DbRunner {
  all<T = any>(sql: string, params?: any[]): Promise<T[]>;
  get<T = any>(sql: string, params?: any[]): Promise<T | undefined>;
  run(sql: string, params?: any[]): Promise<{ lastInsertRowid: number; changes: number }>;
}

function createPgRunner(client: Pool | PoolClient): DbRunner {
  return {
    async all<T = any>(sql: string, params: any[] = []): Promise<T[]> {
      const res = await client.query(toPgSql(sql), params);
      return res.rows as T[];
    },
    async get<T = any>(sql: string, params: any[] = []): Promise<T | undefined> {
      const res = await client.query(toPgSql(sql), params);
      return res.rows[0] as T | undefined;
    },
    async run(sql: string, params: any[] = []): Promise<{ lastInsertRowid: number; changes: number }> {
      let pgSql = toPgSql(sql).trim();
      const isInsert = /^INSERT\s+INTO/i.test(pgSql);
      const hasReturning = /\bRETURNING\b/i.test(pgSql);
      // Para tabelas com coluna id, adiciona RETURNING id quando é INSERT simples
      const noIdTables = /\b(configuracoes_sistema|mostra_artistas)\b/i.test(pgSql);
      if (isInsert && !hasReturning && !noIdTables) {
        pgSql = `${pgSql} RETURNING id`;
      }
      const res = await client.query(pgSql, params);
      const lastId = res.rows?.[0]?.id ? Number(res.rows[0].id) : 0;
      return { lastInsertRowid: lastId, changes: res.rowCount ?? 0 };
    },
  };
}

const sqliteRunner: DbRunner = {
  async all<T = any>(sql: string, params: any[] = []): Promise<T[]> {
    return sqliteDb.prepare(sql).all(...params) as T[];
  },
  async get<T = any>(sql: string, params: any[] = []): Promise<T | undefined> {
    return sqliteDb.prepare(sql).get(...params) as T | undefined;
  },
  async run(sql: string, params: any[] = []): Promise<{ lastInsertRowid: number; changes: number }> {
    const info = sqliteDb.prepare(sql).run(...params);
    return { lastInsertRowid: Number(info.lastInsertRowid || 0), changes: Number(info.changes || 0) };
  },
};

export const database: DbRunner = isPostgres && pool ? createPgRunner(pool) : sqliteRunner;

export async function withTransaction<T>(fn: (tx: DbRunner) => Promise<T>): Promise<T> {
  if (isPostgres && pool) {
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      const result = await fn(createPgRunner(client));
      await client.query('COMMIT');
      return result;
    } catch (err) {
      await client.query('ROLLBACK');
      throw err;
    } finally {
      client.release();
    }
  } else {
    sqliteDb.exec('BEGIN');
    try {
      const result = await fn(sqliteRunner);
      sqliteDb.exec('COMMIT');
      return result;
    } catch (err) {
      sqliteDb.exec('ROLLBACK');
      throw err;
    }
  }
}

export async function closePool(): Promise<void> {
  if (pool) await pool.end();
}
