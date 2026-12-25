import 'dotenv/config';
import fs from 'node:fs';
import path from 'node:path';
import { Pool } from 'pg';
import { db as sqliteDb, initDatabase as initSqlite } from './db.js';

async function migrar() {
  const databaseUrl = process.env.DATABASE_URL?.trim();
  if (!databaseUrl) {
    console.error('ERRO: DATABASE_URL não está configurada em Backend/.env');
    process.exit(1);
  }

  // Garante que o SQLite local está inicializado
  initSqlite();

  const pool = new Pool({
    connectionString: databaseUrl,
    ssl: { rejectUnauthorized: false },
  });

  const client = await pool.connect();
  try {
    console.log('1/3 Aplicando schema PostgreSQL + PostGIS no Supabase...');
    const schemaPath = path.resolve(process.cwd(), 'supabase', 'schema.sql');
    const schemaSql = fs.readFileSync(schemaPath, 'utf8');
    await client.query(schemaSql);
    console.log('    Schema aplicado com sucesso!');

    console.log('2/3 Migrando dados locais (cidades, 2.291 pontos, grupos, Mostras, B.O.A., regras e auditoria)...');

    const tabelasOrdenadas: Array<{ nome: string; boolCols?: string[]; conflictCol?: string }> = [
      { nome: 'usuarios_admin', boolCols: ['ativo'], conflictCol: 'id' },
      { nome: 'configuracoes_sistema', conflictCol: 'chave' },
      { nome: 'cidades', conflictCol: 'id' },
      { nome: 'importacoes_pontos', conflictCol: 'id' },
      { nome: 'grupos_pontos', conflictCol: 'id' },
      { nome: 'pontos', boolCols: ['ativo'], conflictCol: 'id' },
      { nome: 'linguagens', conflictCol: 'id' },
      { nome: 'curadores', conflictCol: 'id' },
      { nome: 'mostras', conflictCol: 'id' },
      { nome: 'rodadas', conflictCol: 'id' },
      { nome: 'artistas', boolCols: ['dominio_publico', 'ativo'], conflictCol: 'id' },
      { nome: 'mostra_artistas', conflictCol: 'mostra_id, artista_id' },
      { nome: 'obras', boolCols: ['dominio_publico', 'eh_bonus'], conflictCol: 'id' },
      { nome: 'programacao_rodadas', conflictCol: 'id' },
      { nome: 'tipos_parceiro', conflictCol: 'id' },
      { nome: 'parceiros', boolCols: ['ativo'], conflictCol: 'id' },
      { nome: 'premios', conflictCol: 'id' },
      { nome: 'reservas_pontos', conflictCol: 'id' },
      { nome: 'anuncios_reserva', boolCols: ['ativo'], conflictCol: 'id' },
      { nome: 'regras_pontuacao', boolCols: ['ativo'], conflictCol: 'id' },
      { nome: 'extrato_pontuacao', conflictCol: 'id' },
      { nome: 'logs_sistema', conflictCol: 'id' },
    ];

    await client.query('BEGIN');
    for (const tab of tabelasOrdenadas) {
      const rows = sqliteDb.prepare(`SELECT * FROM ${tab.nome}`).all() as any[];
      if (rows.length === 0) continue;

      const cols = Object.keys(rows[0]);
      const boolSet = new Set(tab.boolCols || []);

      // Batch insert (até 250 linhas por query para os 2.291 pontos subirem em < 2 segundos!)
      const batchSize = 250;
      for (let i = 0; i < rows.length; i += batchSize) {
        const chunk = rows.slice(i, i + batchSize);
        const values: any[] = [];
        const placeholders: string[] = [];

        chunk.forEach((row) => {
          const rowPh: string[] = [];
          cols.forEach((c) => {
            let v = row[c];
            if (boolSet.has(c)) v = Boolean(v);
            values.push(v);
            rowPh.push(`$${values.length}`);
          });
          placeholders.push(`(${rowPh.join(', ')})`);
        });

        const sql = `
          INSERT INTO ${tab.nome} (${cols.join(', ')})
          VALUES ${placeholders.join(', ')}
          ON CONFLICT (${tab.conflictCol}) DO NOTHING
        `;
        await client.query(sql, values);
      }

      // Sincroniza a sequence BIGSERIAL para evitar colisão de IDs em novos INSERTs
      if (tab.conflictCol === 'id') {
        await client.query(
          `SELECT setval(pg_get_serial_sequence('${tab.nome}', 'id'), COALESCE((SELECT MAX(id) FROM ${tab.nome}), 1), true)`
        );
      }
      console.log(`    ✓ ${tab.nome}: ${rows.length} registros sincronizados`);
    }
    await client.query('COMMIT');

    console.log('3/3 Validando consulta espacial PostGIS (3 pontos mais próximos do Farol da Barra)...');
    const near = await client.query('SELECT * FROM buscar_pontos_proximos(-13.0103, -38.5329, 3)');
    near.rows.forEach((r) => {
      console.log(`    📍 ${r.descricao} (${r.categoria}) — ${Math.round(r.distancia_metros)}m`);
    });

    console.log('\nMIGRAÇÃO PARA O SUPABASE CONCLUÍDA COM SUCESSO!');
  } catch (err) {
    await client.query('ROLLBACK').catch(() => {});
    console.error('Erro na migração:', err);
    process.exit(1);
  } finally {
    client.release();
    await pool.end();
  }
}

migrar();
