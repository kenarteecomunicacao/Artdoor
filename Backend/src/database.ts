import 'dotenv/config';
import { Pool, type PoolClient } from 'pg';
import bcrypt from 'bcryptjs';
import fs from 'node:fs';
import path from 'node:path';

export const isPostgres = Boolean(process.env.DATABASE_URL && process.env.DATABASE_URL.trim());

let pool: Pool | null = null;
let sqliteDb: any = null;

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
    const fase4SchemaPath = path.resolve(process.cwd(), 'supabase', 'schema_fase4.sql');
    await pool.query(fs.readFileSync(schemaPath, 'utf8'));
    if (fs.existsSync(mobileSchemaPath)) {
      await pool.query(fs.readFileSync(mobileSchemaPath, 'utf8'));
    }
    if (fs.existsSync(fase4SchemaPath)) {
      await pool.query(fs.readFileSync(fase4SchemaPath, 'utf8'));
    }
    await pool.query(
      `ALTER TABLE jogadores ADD COLUMN IF NOT EXISTS notif_prefs_json TEXT NOT NULL DEFAULT '{"obras_proximas":true,"autores_completos":false,"rodadas_premios":true,"quizzes_pesquisas":true}'`
    );
    // Colunas de enriquecimento por CNPJ (Receita Federal) — idempotentes para bancos já criados
    await pool.query(`ALTER TABLE anunciantes_contas ADD COLUMN IF NOT EXISTS situacao_cadastral TEXT DEFAULT 'ATIVA'`);
    await pool.query(`ALTER TABLE anunciantes_contas ADD COLUMN IF NOT EXISTS cnae_principal TEXT DEFAULT ''`);
    await pool.query(`ALTER TABLE anunciantes_contas ADD COLUMN IF NOT EXISTS cnaes_secundarios_json TEXT DEFAULT '[]'`);
    await pool.query(`ALTER TABLE anunciantes_contas ADD COLUMN IF NOT EXISTS endereco_completo TEXT DEFAULT ''`);
    await pool.query(`ALTER TABLE anunciantes_contas ADD COLUMN IF NOT EXISTS cep TEXT DEFAULT ''`);
    await pool.query(`ALTER TABLE anunciantes_contas ADD COLUMN IF NOT EXISTS municipio TEXT DEFAULT ''`);
    await pool.query(`ALTER TABLE anunciantes_contas ADD COLUMN IF NOT EXISTS uf TEXT DEFAULT ''`);
    await pool.query(`ALTER TABLE anunciantes_clientes ADD COLUMN IF NOT EXISTS razao_social TEXT DEFAULT ''`);
    await pool.query(`ALTER TABLE anunciantes_clientes ADD COLUMN IF NOT EXISTS situacao_cadastral TEXT DEFAULT 'ATIVA'`);
    await pool.query(`ALTER TABLE anunciantes_clientes ADD COLUMN IF NOT EXISTS cnae_principal TEXT DEFAULT ''`);
    await pool.query(`ALTER TABLE anunciantes_clientes ADD COLUMN IF NOT EXISTS endereco_completo TEXT DEFAULT ''`);
    await pool.query(`ALTER TABLE parceiros ADD COLUMN IF NOT EXISTS cnpj TEXT DEFAULT ''`);
    await pool.query(`ALTER TABLE parceiros ADD COLUMN IF NOT EXISTS razao_social TEXT DEFAULT ''`);
    await pool.query(`ALTER TABLE parceiros ADD COLUMN IF NOT EXISTS situacao_cadastral TEXT DEFAULT 'ATIVA'`);
    await pool.query(`ALTER TABLE parceiros ADD COLUMN IF NOT EXISTS cnae_principal TEXT DEFAULT ''`);
    await pool.query(`ALTER TABLE parceiros ADD COLUMN IF NOT EXISTS cnaes_secundarios_json TEXT DEFAULT '[]'`);
    await pool.query(`ALTER TABLE parceiros ADD COLUMN IF NOT EXISTS endereco_completo TEXT DEFAULT ''`);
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
    // Tabela de armazenamento permanente de mídias no Supabase (evita perda em disco efêmero do Render)
    await pool.query(`
      CREATE TABLE IF NOT EXISTS arquivos_midia (
        id BIGSERIAL PRIMARY KEY,
        chave TEXT NOT NULL UNIQUE,
        pasta TEXT NOT NULL DEFAULT 'geral',
        nome_original TEXT NOT NULL DEFAULT '',
        mimetype TEXT NOT NULL DEFAULT 'application/octet-stream',
        tamanho_bytes INTEGER NOT NULL DEFAULT 0,
        conteudo_base64 TEXT NOT NULL,
        criado_em TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `);
    await pool.query(`ALTER TABLE arquivos_midia ENABLE ROW LEVEL SECURITY`);
    // Tabela de moderação de fotos com o prêmio (+30 pts, Opção A com travas LGPD)
    await pool.query(`
      CREATE TABLE IF NOT EXISTS fotos_premios (
        id BIGSERIAL PRIMARY KEY,
        resgate_id BIGINT NOT NULL UNIQUE REFERENCES resgates_premios(id) ON DELETE CASCADE,
        jogador_id BIGINT NOT NULL REFERENCES jogadores(id) ON DELETE CASCADE,
        mostra_id BIGINT NOT NULL REFERENCES mostras(id) ON DELETE CASCADE,
        cidade_nome TEXT NOT NULL DEFAULT 'Salvador',
        premio_nome TEXT NOT NULL DEFAULT '',
        codigo_link TEXT NOT NULL UNIQUE,
        foto_url TEXT NOT NULL DEFAULT '',
        hashtag TEXT NOT NULL DEFAULT '#artdoorsalvador',
        declarou_maioridade_terceiros BOOLEAN NOT NULL DEFAULT FALSE,
        autorizou_repost BOOLEAN NOT NULL DEFAULT FALSE,
        status TEXT NOT NULL DEFAULT 'pendente',
        pontos_creditados INTEGER NOT NULL DEFAULT 0,
        motivo_recusa TEXT DEFAULT '',
        visualizacoes INTEGER NOT NULL DEFAULT 0,
        descarte_previsto_em TIMESTAMPTZ,
        criado_em TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        avaliado_em TIMESTAMPTZ
      )
    `);
    await pool.query(`ALTER TABLE fotos_premios ENABLE ROW LEVEL SECURITY`);
    // Tabelas de Pesquisas Geolocalizadas (anônimas LGPD por Ponto de Arte) e Quizzes Culturais
    await pool.query(`
      CREATE TABLE IF NOT EXISTS formularios_interativos (
        id BIGSERIAL PRIMARY KEY,
        cidade_id BIGINT NOT NULL REFERENCES cidades(id) ON DELETE CASCADE,
        mostra_id BIGINT REFERENCES mostras(id) ON DELETE SET NULL,
        tipo TEXT NOT NULL DEFAULT 'pesquisa',
        titulo TEXT NOT NULL,
        descricao TEXT DEFAULT '',
        pontuacao INTEGER NOT NULL DEFAULT 120,
        escopo_entrega TEXT NOT NULL DEFAULT 'todos_pontos_aleatorio',
        categorias_json TEXT NOT NULL DEFAULT '[]',
        pontos_ids_json TEXT NOT NULL DEFAULT '[]',
        perguntas_json TEXT NOT NULL DEFAULT '[]',
        ativo BOOLEAN NOT NULL DEFAULT TRUE,
        criado_em TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `);
    await pool.query(`ALTER TABLE formularios_interativos ENABLE ROW LEVEL SECURITY`);
    await pool.query(`
      CREATE TABLE IF NOT EXISTS formularios_participacoes (
        id BIGSERIAL PRIMARY KEY,
        formulario_id BIGINT NOT NULL REFERENCES formularios_interativos(id) ON DELETE CASCADE,
        jogador_id BIGINT NOT NULL REFERENCES jogadores(id) ON DELETE CASCADE,
        ponto_id BIGINT REFERENCES pontos(id) ON DELETE SET NULL,
        acertos INTEGER,
        total_perguntas INTEGER,
        pontos_creditados INTEGER NOT NULL DEFAULT 0,
        criado_em TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `);
    await pool.query(`ALTER TABLE formularios_participacoes ENABLE ROW LEVEL SECURITY`);
    await pool.query(`
      CREATE TABLE IF NOT EXISTS formularios_respostas_anonimas (
        id BIGSERIAL PRIMARY KEY,
        formulario_id BIGINT NOT NULL REFERENCES formularios_interativos(id) ON DELETE CASCADE,
        ponto_id BIGINT REFERENCES pontos(id) ON DELETE SET NULL,
        categoria_ponto TEXT DEFAULT '',
        bairro_ponto TEXT DEFAULT '',
        respostas_json TEXT NOT NULL DEFAULT '{}',
        criado_em TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `);
    await pool.query(`ALTER TABLE formularios_respostas_anonimas ENABLE ROW LEVEL SECURITY`);
    // Garante regra pontuável FOTO_PREMIO_HASHTAG (30 pts, 1x por prêmio)
    await pool.query(
      `INSERT INTO regras_pontuacao (codigo, nome, descricao, pontos, multiplicador_primeiro_clique, limite_por_obra, tipo, ativo, vigencia_futura)
       VALUES (
         'FOTO_PREMIO_HASHTAG',
         'Compartilhar foto com o prêmio (#artdoor)',
         'Foto com o prêmio carimbada automaticamente com o galo, link rastreável e #artdoor da cidade (1× por prêmio, sujeita à aprovação da KEN e travas LGPD)',
         30, 1, 1, 'missao', true, 'Imediata'
       )
       ON CONFLICT (codigo) DO NOTHING`
    );
    // Colunas Caminho A (Clube de Pontos + Drop Cultural + Estoque) em premios
    await pool.query(`ALTER TABLE premios ADD COLUMN IF NOT EXISTS custo_pontos INTEGER NOT NULL DEFAULT 300`);
    await pool.query(`ALTER TABLE premios ADD COLUMN IF NOT EXISTS estoque_total INTEGER NOT NULL DEFAULT 5`);
    await pool.query(`ALTER TABLE premios ADD COLUMN IF NOT EXISTS estoque_disponivel INTEGER NOT NULL DEFAULT 5`);
    await pool.query(`ALTER TABLE premios ADD COLUMN IF NOT EXISTS resgate_imediato BOOLEAN NOT NULL DEFAULT FALSE`);
    // Garante configurações globais de permuta cultural e Drop Cultural no Supabase
    await pool.query(
      `INSERT INTO configuracoes_sistema (chave, valor, descricao) VALUES
       ('cota_pontos_por_premio_parceiro', '10', 'Quantidade de pontos de contrapartida por produto cultural de parceiro'),
       ('percentual_max_parceiros_cidade', '10', 'Percentual máximo (%) dos pontos da cidade destinado a parceiros culturais (permuta)'),
       ('drop_dia_semana', 'quinta', 'Dia da semana em que abre o Drop Cultural da Vitrine de Prêmios'),
       ('drop_horario', '19:00', 'Horário (Brasília) de abertura do Drop Cultural semanal'),
       ('drop_modo_teste_aberto', 'true', 'Mantém a vitrine do Drop aberta para testes locais (desativar em produção)')
       ON CONFLICT (chave) DO NOTHING`
    );
    // Garante conta demo de Agência no Admin Anunciantes + conta demo do Teatro Castro Alves no Admin Parceiros
    const existeAg = await pool.query("SELECT id FROM anunciantes_contas WHERE lower(email) = 'agencia@exemplo.com.br'");
    if (existeAg.rowCount === 0) {
      const hash = bcrypt.hashSync('artdoor2026', 10);
      const agRes = await pool.query(
        `INSERT INTO anunciantes_contas (tipo, razao_social, nome_fantasia, cnpj, email, senha_hash, responsavel)
         VALUES ('agencia', 'Criativa Bahia Publicidade Ltda', 'Agência Criativa Bahia', '12.345.678/0001-90', 'agencia@exemplo.com.br', $1, 'Lucas Oliveira')
         RETURNING id`,
        [hash]
      );
      const agId = agRes.rows[0]?.id;
      if (agId) {
        await pool.query(
          `INSERT INTO anunciantes_clientes (conta_id, nome_marca, cnpj, segmento) VALUES
           ($1, 'Outback Salvador', '22.111.333/0001-10', 'Gastronomia'),
           ($1, 'Shopping Barra', '33.444.555/0001-20', 'Varejo / Shopping')`,
          [agId]
        );
      }
    }
    const existeParc = await pool.query("SELECT id FROM parceiros_contas WHERE lower(email) = 'parcerias@tca.ba.gov.br'");
    if (existeParc.rowCount === 0) {
      const tca = await pool.query("SELECT id FROM parceiros WHERE lower(nome) LIKE '%teatro castro alves%' LIMIT 1");
      if (tca.rows[0]?.id) {
        const hash = bcrypt.hashSync('artdoor2026', 10);
        await pool.query(
          `INSERT INTO parceiros_contas (parceiro_id, email, senha_hash) VALUES ($1, 'parcerias@tca.ba.gov.br', $2) ON CONFLICT (email) DO NOTHING`,
          [tca.rows[0].id, hash]
        );
      }
    }
    console.log('Conectado ao Supabase (PostgreSQL + PostGIS + Fases 1-4) com sucesso!');
  } else {
    const sqliteMod = await import('./db.js');
    sqliteDb = sqliteMod.db;
    sqliteMod.initDatabase();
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
