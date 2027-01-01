import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import multer from 'multer';
import bcrypt from 'bcryptjs';
import fs from 'node:fs';
import path from 'node:path';
import { database, initAppDatabase, isPostgres, withTransaction } from './database.js';
import { parseGeoFile } from './parsers/geoParser.js';
import { exigirAuth, gerarToken, type AuthRequest } from './middleware/auth.js';
import { mobileRouter } from './routes/mobile.js';
import { publicoRouter } from './routes/publico.js';
import { anunciantesRouter } from './routes/anunciantes.js';
import { parceirosPortalRouter } from './routes/parceiros.js';
import { formulariosRouter } from './routes/formularios.js';
import { consultarCnpjReceita } from './utils/cnpj.js';
import { salvarMidiaPermanente } from './utils/storage.js';

const app = express();
app.set('trust proxy', 1);
const PORT = Number(process.env.PORT || 3333);

const uploadsDir = path.resolve(process.cwd(), 'uploads');
if (!fs.existsSync(uploadsDir)) {
  fs.mkdirSync(uploadsDir, { recursive: true });
}

app.use(helmet({ crossOriginResourcePolicy: { policy: 'cross-origin' } }));
app.use(cors({ origin: true, credentials: true }));
app.use(express.json({ limit: '15mb' }));
app.use('/uploads', express.static(uploadsDir));
app.use('/api/mobile', mobileRouter);
app.use('/api/publico', publicoRouter);
app.use('/api/anunciantes', anunciantesRouter);
app.use('/api/parceiros-portal', parceirosPortalRouter);
app.use('/api/formularios', formulariosRouter);

const uploadMemoria = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 25 * 1024 * 1024 },
});

const uploadMidia = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 25 * 1024 * 1024 },
});

const boolVal = (v: unknown) => (isPostgres ? Boolean(v) : v ? 1 : 0);
const isUniqueError = (err: any) =>
  err?.code === '23505' || String(err?.message || '').toUpperCase().includes('UNIQUE');

const asyncHandler =
  (fn: (req: any, res: any, next: any) => Promise<any>) => (req: any, res: any, next: any) =>
    Promise.resolve(fn(req, res, next)).catch((err) => {
      console.error('Erro na rota:', err);
      res.status(500).json({ erro: err?.message || 'Erro interno no servidor.' });
    });

// ======================== SAÚDE & AUTH ========================

app.get('/api/health', (_req, res) => {
  res.json({
    status: 'ok',
    servico: 'ARTDOOR API (KEN)',
    versao: '1.1.0',
    banco: isPostgres ? 'Supabase (PostgreSQL + PostGIS)' : 'SQLite (local)',
  });
});

// Consulta pública de CNPJ (BrasilAPI + fallback CNPJ.ws) — usada por Admin Anunciantes e Admin Parceiros
app.get(
  '/api/cnpj/:cnpj',
  asyncHandler(async (req, res) => {
    try {
      const dados = await consultarCnpjReceita(req.params.cnpj);
      res.json(dados);
    } catch (err: any) {
      res.status(err?.status || 500).json({ erro: err?.message || 'Erro ao consultar CNPJ.' });
    }
  })
);

app.post(
  '/api/auth/login',
  asyncHandler(async (req, res) => {
    const { email, senha } = req.body ?? {};
    if (!email || !senha) {
      res.status(400).json({ erro: 'Informe e-mail/usuário e senha.' });
      return;
    }
    const emailNorm = String(email).trim().toLowerCase();
    const user = await database.get(
      'SELECT id, nome, email, senha_hash, perfil, ativo FROM usuarios_admin WHERE lower(email) = ? OR lower(nome) = ?',
      [emailNorm, emailNorm]
    );

    if (!user || !user.ativo || !bcrypt.compareSync(String(senha), user.senha_hash)) {
      res.status(401).json({ erro: 'Credenciais inválidas.' });
      return;
    }

    const payload = { id: Number(user.id), nome: user.nome, email: user.email, perfil: user.perfil };
    const token = gerarToken(payload);
    res.json({ token, usuario: payload });
  })
);

app.get('/api/auth/me', exigirAuth, (req: AuthRequest, res) => {
  res.json({ usuario: req.user });
});

// ======================== UPLOAD DE MÍDIA (PERMANENTE NO SUPABASE) ========================

app.post(
  '/api/upload',
  exigirAuth,
  uploadMidia.single('arquivo'),
  asyncHandler(async (req, res) => {
    if (!req.file) {
      res.status(400).json({ erro: 'Nenhum arquivo enviado.' });
      return;
    }
    const salvo = await salvarMidiaPermanente({
      buffer: req.file.buffer,
      originalname: req.file.originalname,
      mimetype: req.file.mimetype,
      pasta: 'obras',
      req,
    });
    res.json({
      url: salvo.url,
      nome_original: salvo.nome_original,
      tamanho: salvo.tamanho,
      mimetype: salvo.mimetype,
      destino: salvo.destino,
    });
  })
);

// Servir mídias permanentes armazenadas no Supabase DB (fallback automático quando sem Service Role Key)
app.get(
  '/api/midia/:chave',
  asyncHandler(async (req, res) => {
    const chave = String(req.params.chave || '').trim();
    if (!chave) {
      res.status(400).json({ erro: 'Chave de mídia inválida.' });
      return;
    }
    const row = await database.get(
      'SELECT mimetype, conteudo_base64 FROM arquivos_midia WHERE chave = ?',
      [chave]
    );
    if (!row || !row.conteudo_base64) {
      res.status(404).json({ erro: 'Arquivo de mídia não encontrado.' });
      return;
    }
    const buf = Buffer.from(String(row.conteudo_base64), 'base64');
    res.setHeader('Content-Type', row.mimetype || 'application/octet-stream');
    res.setHeader('Content-Length', String(buf.length));
    res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
    res.setHeader('Cross-Origin-Resource-Policy', 'cross-origin');
    res.send(buf);
  })
);

// ======================== CONFIGURAÇÕES GLOBAIS ========================

app.get(
  '/api/configuracoes',
  exigirAuth,
  asyncHandler(async (_req, res) => {
    const rows = await database.all('SELECT chave, valor, descricao, atualizado_em FROM configuracoes_sistema ORDER BY chave');
    res.json(rows);
  })
);

app.put(
  '/api/configuracoes',
  exigirAuth,
  asyncHandler(async (req, res) => {
    const updates = req.body as Record<string, string | number | boolean>;
    if (!updates || typeof updates !== 'object') {
      res.status(400).json({ erro: 'Payload inválido.' });
      return;
    }
    const valorAnteriorRow =
      updates.valor_padrao_ponto !== undefined
        ? await database.get("SELECT valor FROM configuracoes_sistema WHERE chave = 'valor_padrao_ponto'")
        : null;
    const valorAnteriorPonto = valorAnteriorRow ? Number(valorAnteriorRow.valor) : null;

    for (const [chave, valor] of Object.entries(updates)) {
      await database.run(
        "UPDATE configuracoes_sistema SET valor = ?, atualizado_em = datetime('now') WHERE chave = ?",
        [String(valor), chave]
      );
    }
    if (updates.raio_padrao_metros && req.query.aplicarTodos === 'true') {
      const raio = Number(updates.raio_padrao_metros);
      if (Number.isFinite(raio) && raio > 0) {
        await database.run('UPDATE pontos SET raio_metros = ?', [raio]);
      }
    }
    if (updates.valor_padrao_ponto !== undefined) {
      const novoValor = Number(updates.valor_padrao_ponto);
      if (Number.isFinite(novoValor) && novoValor > 0) {
        if (req.query.aplicarTodos === 'true' || !valorAnteriorPonto) {
          await database.run('UPDATE pontos SET valor_reais = ?', [novoValor]);
        } else if (novoValor !== valorAnteriorPonto) {
          await database.run('UPDATE pontos SET valor_reais = ? WHERE valor_reais = ?', [novoValor, valorAnteriorPonto]);
        }
      }
    }
    const rows = await database.all('SELECT chave, valor, descricao, atualizado_em FROM configuracoes_sistema ORDER BY chave');
    res.json(rows);
  })
);

// ======================== CIDADES (CONURBAÇÕES) ========================

app.get(
  '/api/cidades',
  exigirAuth,
  asyncHandler(async (_req, res) => {
    const cidades = await database.all(`
      SELECT c.*,
        (SELECT COUNT(*) FROM pontos p WHERE p.cidade_id = c.id) AS total_pontos,
        (SELECT COUNT(*) FROM grupos_pontos g WHERE g.cidade_id = c.id) AS total_grupos,
        (SELECT COUNT(*) FROM mostras m WHERE m.cidade_id = c.id) AS total_mostras
      FROM cidades c
      ORDER BY c.nome ASC
    `);
    res.json(
      cidades.map((c) => ({
        ...c,
        id: Number(c.id),
        total_pontos: Number(c.total_pontos || 0),
        total_grupos: Number(c.total_grupos || 0),
        total_mostras: Number(c.total_mostras || 0),
      }))
    );
  })
);

app.get(
  '/api/cidades/:id/resumo',
  exigirAuth,
  asyncHandler(async (req, res) => {
    const cidadeId = Number(req.params.id);
    const cidade = await database.get('SELECT * FROM cidades WHERE id = ?', [cidadeId]);
    if (!cidade) {
      res.status(404).json({ erro: 'Cidade não encontrada.' });
      return;
    }
    const totalPontos = Number((await database.get('SELECT COUNT(*) AS n FROM pontos WHERE cidade_id = ?', [cidadeId]))?.n || 0);
    const totalGrupos = Number((await database.get('SELECT COUNT(*) AS n FROM grupos_pontos WHERE cidade_id = ?', [cidadeId]))?.n || 0);
    const categorias = (
      await database.all('SELECT categoria, COUNT(*) AS total FROM pontos WHERE cidade_id = ? GROUP BY categoria ORDER BY total DESC', [cidadeId])
    ).map((c) => ({ categoria: c.categoria, total: Number(c.total) }));

    const mostras = await database.all(
      `
      SELECT m.*,
        l1.nome AS linguagem_1_nome, l1.sigla AS linguagem_1_sigla,
        l2.nome AS linguagem_2_nome, l2.sigla AS linguagem_2_sigla
      FROM mostras m
      LEFT JOIN linguagens l1 ON l1.id = m.linguagem_1_id
      LEFT JOIN linguagens l2 ON l2.id = m.linguagem_2_id
      WHERE m.cidade_id = ?
      ORDER BY m.numero DESC, m.id DESC
    `,
      [cidadeId]
    );

    const mostraAtiva = mostras.find((m) => m.status === 'ativa') || mostras[0] || null;
    let rodadaAtiva: any = null;
    if (mostraAtiva) {
      rodadaAtiva =
        (await database.get("SELECT * FROM rodadas WHERE mostra_id = ? AND status = 'ativa' LIMIT 1", [mostraAtiva.id])) ||
        (await database.get('SELECT * FROM rodadas WHERE mostra_id = ? ORDER BY numero ASC LIMIT 1', [mostraAtiva.id])) ||
        null;
    }

    const curadoresTodos = await database.all('SELECT id, nome FROM curadores');
    const mapaCuradores = new Map(curadoresTodos.map((c) => [Number(c.id), c.nome]));

    const mostrasEnriquecidas = mostras.map((m) => {
      const ids: number[] = safeJsonArray(m.curadores_json).map(Number);
      return {
        ...m,
        id: Number(m.id),
        curadores_nomes: ids.map((id) => mapaCuradores.get(id)).filter(Boolean),
      };
    });

    res.json({
      cidade: { ...cidade, id: Number(cidade.id), total_pontos: totalPontos, total_grupos: totalGrupos },
      categorias,
      mostras: mostrasEnriquecidas,
      mostra_ativa: mostraAtiva ? mostrasEnriquecidas.find((m) => m.id === Number(mostraAtiva.id)) : null,
      rodada_ativa: rodadaAtiva,
    });
  })
);

app.post(
  '/api/cidades',
  exigirAuth,
  asyncHandler(async (req, res) => {
    const {
      nome,
      codigo,
      uf = '',
      pais = 'Brasil',
      continente = 'América do Sul',
      municipios_contiguos = '',
      extensao_territorial = '',
      populacao = '',
      inicio_operacao = new Date().toISOString().slice(0, 10),
    } = req.body ?? {};

    if (!nome || !codigo) {
      res.status(400).json({ erro: 'Nome da cidade e código são obrigatórios.' });
      return;
    }
    try {
      const info = await database.run(
        `INSERT INTO cidades
          (nome, codigo, uf, pais, continente, municipios_contiguos, extensao_territorial, populacao, inicio_operacao)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          String(nome).trim(),
          String(codigo).trim().toUpperCase(),
          String(uf).trim().toUpperCase(),
          String(pais).trim(),
          String(continente).trim(),
          String(municipios_contiguos).trim(),
          String(extensao_territorial).trim(),
          String(populacao).trim(),
          String(inicio_operacao).trim(),
        ]
      );
      const created = await database.get('SELECT * FROM cidades WHERE id = ?', [info.lastInsertRowid]);
      res.status(201).json(created);
    } catch (err: any) {
      if (isUniqueError(err)) {
        res.status(409).json({ erro: 'Já existe uma cidade com esse código.' });
        return;
      }
      throw err;
    }
  })
);

app.delete(
  '/api/cidades/:id',
  exigirAuth,
  asyncHandler(async (req, res) => {
    await database.run('DELETE FROM cidades WHERE id = ?', [Number(req.params.id)]);
    res.json({ ok: true });
  })
);

// ======================== IMPORTAÇÃO E GESTÃO DE PONTOS ========================

// Endpoint geoespacial pronto para o App Mobile (Fase 2 — usa PostGIS quando conectado ao Supabase!)
app.get(
  '/api/pontos/proximos',
  asyncHandler(async (req, res) => {
    const lat = Number(req.query.lat);
    const lng = Number(req.query.lng);
    const limite = Math.min(Math.max(Number(req.query.limite || 20), 1), 100);
    if (!Number.isFinite(lat) || !Number.isFinite(lng)) {
      res.status(400).json({ erro: 'Informe lat e lng válidos.' });
      return;
    }
    if (isPostgres) {
      const rows = await database.all('SELECT * FROM buscar_pontos_proximos(?, ?, ?)', [lat, lng, limite]);
      res.json(rows);
      return;
    }
    // Fallback Haversine aproximado em SQLite local
    const todos = await database.all('SELECT id, descricao, categoria, latitude, longitude, raio_metros FROM pontos WHERE ativo = 1');
    const comDist = todos
      .map((p) => ({
        ...p,
        distancia_metros: haversineMetros(lat, lng, Number(p.latitude), Number(p.longitude)),
      }))
      .sort((a, b) => a.distancia_metros - b.distancia_metros)
      .slice(0, limite);
    res.json(comDist);
  })
);

app.get(
  '/api/cidades/:cidadeId/importacoes',
  exigirAuth,
  asyncHandler(async (req, res) => {
    const rows = await database.all('SELECT * FROM importacoes_pontos WHERE cidade_id = ? ORDER BY id DESC', [
      Number(req.params.cidadeId),
    ]);
    res.json(rows);
  })
);

app.post(
  '/api/cidades/:cidadeId/importacoes',
  exigirAuth,
  uploadMemoria.single('arquivo'),
  asyncHandler(async (req, res) => {
    const cidadeId = Number(req.params.cidadeId);
    const nome = String(req.body?.nome || req.file?.originalname || 'Importação de Pontos').trim();
    const bairroPadrao = String(req.body?.bairro || '').trim();

    if (!req.file) {
      res.status(400).json({ erro: 'Anexe um arquivo .kml ou .geojson.' });
      return;
    }

    const raw = req.file.buffer.toString('utf8');
    const { formato, pontos } = parseGeoFile(req.file.originalname, raw);

    if (pontos.length === 0) {
      res.status(400).json({ erro: 'Nenhum ponto geográfico válido encontrado no arquivo.' });
      return;
    }

    const raioPadrao = Number(
      (await database.get("SELECT valor FROM configuracoes_sistema WHERE chave = 'raio_padrao_metros'"))?.valor || 50
    );
    const valorPadrao = Number(
      (await database.get("SELECT valor FROM configuracoes_sistema WHERE chave = 'valor_padrao_ponto'"))?.valor || 10
    );

    const importacaoId = await withTransaction(async (tx) => {
      const impInfo = await tx.run(
        'INSERT INTO importacoes_pontos (cidade_id, nome, nome_arquivo, formato, total_pontos, status) VALUES (?, ?, ?, ?, ?, ?)',
        [cidadeId, nome, req.file!.originalname, formato, pontos.length, 'Concluído']
      );
      const id = impInfo.lastInsertRowid;

      for (const p of pontos) {
        await tx.run(
          `INSERT INTO pontos (cidade_id, importacao_id, descricao, categoria, bairro, latitude, longitude, raio_metros, valor_reais)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [cidadeId, id, p.descricao, p.categoria, p.bairro || bairroPadrao, p.latitude, p.longitude, raioPadrao, valorPadrao]
        );
      }
      return id;
    });

    const created = await database.get('SELECT * FROM importacoes_pontos WHERE id = ?', [importacaoId]);
    res.status(201).json({ importacao: created, total_importado: pontos.length });
  })
);

app.get(
  '/api/cidades/:cidadeId/pontos',
  exigirAuth,
  asyncHandler(async (req, res) => {
    const cidadeId = Number(req.params.cidadeId);
    const { busca = '', categoria = '', grupo_id = '', limite = '2500', pagina = '1' } = req.query as Record<string, string>;

    const where: string[] = ['p.cidade_id = ?'];
    const params: any[] = [cidadeId];

    if (busca.trim()) {
      where.push('(p.descricao LIKE ? OR p.bairro LIKE ? OR p.categoria LIKE ?)');
      const like = `%${busca.trim()}%`;
      params.push(like, like, like);
    }
    if (categoria.trim() && categoria !== 'TODAS') {
      where.push('p.categoria = ?');
      params.push(categoria.trim());
    }
    if (grupo_id === 'SEM_GRUPO') {
      where.push('p.grupo_id IS NULL');
    } else if (grupo_id && grupo_id !== 'TODOS') {
      where.push('p.grupo_id = ?');
      params.push(Number(grupo_id));
    }

    const whereSql = where.join(' AND ');
    const total = Number((await database.get(`SELECT COUNT(*) AS n FROM pontos p WHERE ${whereSql}`, params))?.n || 0);

    const lim = Math.min(Math.max(Number(limite) || 100, 1), 5000);
    const pag = Math.max(Number(pagina) || 1, 1);
    const offset = (pag - 1) * lim;

    const itens = (
      await database.all(
        `
      SELECT p.id, p.cidade_id, p.descricao, p.categoria, p.bairro, p.latitude, p.longitude,
             p.raio_metros, p.valor_reais, p.grupo_id, p.ativo, g.nome AS grupo_nome
      FROM pontos p
      LEFT JOIN grupos_pontos g ON g.id = p.grupo_id
      WHERE ${whereSql}
      ORDER BY p.id ASC
      LIMIT ? OFFSET ?
    `,
        [...params, lim, offset]
      )
    ).map((p) => ({
      ...p,
      id: Number(p.id),
      cidade_id: Number(p.cidade_id),
      grupo_id: p.grupo_id ? Number(p.grupo_id) : null,
      latitude: Number(p.latitude),
      longitude: Number(p.longitude),
      raio_metros: Number(p.raio_metros),
      valor_reais: Number(p.valor_reais),
      ativo: p.ativo ? 1 : 0,
    }));

    const categorias = (
      await database.all('SELECT categoria, COUNT(*) AS total FROM pontos WHERE cidade_id = ? GROUP BY categoria ORDER BY total DESC', [cidadeId])
    ).map((c) => ({ categoria: c.categoria, total: Number(c.total) }));

    res.json({ total, pagina: pag, limite: lim, itens, categorias });
  })
);

app.put(
  '/api/pontos/:id',
  exigirAuth,
  asyncHandler(async (req, res) => {
    const id = Number(req.params.id);
    const { descricao, bairro, raio_metros, valor_reais, latitude, longitude, categoria, ativo, grupo_id } = req.body ?? {};
    const atual = await database.get('SELECT * FROM pontos WHERE id = ?', [id]);
    if (!atual) {
      res.status(404).json({ erro: 'Ponto não encontrado.' });
      return;
    }
    await database.run(
      `
    UPDATE pontos SET
      descricao = ?, bairro = ?, raio_metros = ?, valor_reais = ?,
      latitude = ?, longitude = ?, categoria = ?, ativo = ?, grupo_id = ?
    WHERE id = ?
  `,
      [
        descricao ?? atual.descricao,
        bairro ?? atual.bairro,
        raio_metros !== undefined ? Number(raio_metros) : Number(atual.raio_metros),
        valor_reais !== undefined ? Number(valor_reais) : Number(atual.valor_reais),
        latitude !== undefined ? Number(latitude) : Number(atual.latitude),
        longitude !== undefined ? Number(longitude) : Number(atual.longitude),
        categoria ?? atual.categoria,
        ativo !== undefined ? boolVal(ativo) : boolVal(atual.ativo),
        grupo_id !== undefined ? (grupo_id === null ? null : Number(grupo_id)) : atual.grupo_id,
        id,
      ]
    );
    const updated = await database.get(
      'SELECT p.id, p.cidade_id, p.descricao, p.categoria, p.bairro, p.latitude, p.longitude, p.raio_metros, p.valor_reais, p.grupo_id, p.ativo, g.nome AS grupo_nome FROM pontos p LEFT JOIN grupos_pontos g ON g.id = p.grupo_id WHERE p.id = ?',
      [id]
    );
    res.json(updated);
  })
);

app.post(
  '/api/cidades/:cidadeId/pontos/raio-global',
  exigirAuth,
  asyncHandler(async (req, res) => {
    const cidadeId = Number(req.params.cidadeId);
    const raio = Number(req.body?.raio_metros);
    if (!Number.isFinite(raio) || raio <= 0) {
      res.status(400).json({ erro: 'Informe um raio válido em metros.' });
      return;
    }
    const info = await database.run('UPDATE pontos SET raio_metros = ? WHERE cidade_id = ?', [raio, cidadeId]);
    res.json({ atualizados: info.changes, raio_metros: raio });
  })
);

app.delete(
  '/api/pontos/:id',
  exigirAuth,
  asyncHandler(async (req, res) => {
    await database.run('DELETE FROM pontos WHERE id = ?', [Number(req.params.id)]);
    res.json({ ok: true });
  })
);

// ======================== GRUPOS DE PONTOS ========================

app.get(
  '/api/cidades/:cidadeId/grupos',
  exigirAuth,
  asyncHandler(async (req, res) => {
    const cidadeId = Number(req.params.cidadeId);
    const grupos = await database.all(
      `
      SELECT g.*, (SELECT COUNT(*) FROM pontos p WHERE p.grupo_id = g.id) AS total_pontos
      FROM grupos_pontos g
      WHERE g.cidade_id = ?
      ORDER BY g.nome ASC
    `,
      [cidadeId]
    );
    res.json(grupos.map((g) => ({ ...g, id: Number(g.id), total_pontos: Number(g.total_pontos || 0) })));
  })
);

app.post(
  '/api/cidades/:cidadeId/grupos',
  exigirAuth,
  asyncHandler(async (req, res) => {
    const cidadeId = Number(req.params.cidadeId);
    const nome = String(req.body?.nome || '').trim().toUpperCase();
    const pontosIds: number[] = Array.isArray(req.body?.pontos_ids) ? req.body.pontos_ids.map(Number) : [];

    if (!nome) {
      res.status(400).json({ erro: 'Informe o nome do grupo (ex.: A.001).' });
      return;
    }
    const existente = await database.get('SELECT id FROM grupos_pontos WHERE cidade_id = ? AND upper(nome) = ?', [cidadeId, nome]);
    if (existente) {
      res.status(409).json({ erro: `Já existe um grupo com o nome "${nome}" nesta cidade.` });
      return;
    }

    const grupoId = await withTransaction(async (tx) => {
      const info = await tx.run('INSERT INTO grupos_pontos (cidade_id, nome) VALUES (?, ?)', [cidadeId, nome]);
      const gid = info.lastInsertRowid;
      for (const pid of pontosIds) {
        await tx.run('UPDATE pontos SET grupo_id = ? WHERE id = ? AND cidade_id = ?', [gid, pid, cidadeId]);
      }
      return gid;
    });

    const created = await database.get(
      'SELECT g.*, (SELECT COUNT(*) FROM pontos p WHERE p.grupo_id = g.id) AS total_pontos FROM grupos_pontos g WHERE g.id = ?',
      [grupoId]
    );
    res.status(201).json({ ...created, id: Number(created.id), total_pontos: Number(created.total_pontos || 0) });
  })
);

app.post(
  '/api/cidades/:cidadeId/grupos/auto-distribuir',
  exigirAuth,
  asyncHandler(async (req, res) => {
    const cidadeId = Number(req.params.cidadeId);
    const cidade = await database.get('SELECT id, distribuicao_grupos_em FROM cidades WHERE id = ?', [cidadeId]);
    if (!cidade) {
      res.status(404).json({ erro: 'Cidade não encontrada.' });
      return;
    }
    if (cidade.distribuicao_grupos_em) {
      res.status(409).json({
        erro: `A distribuição automática de pontos já foi realizada nesta cidade em ${cidade.distribuicao_grupos_em}.`,
      });
      return;
    }

    const quantidadeGrupos = Math.min(Math.max(Number(req.body?.quantidade_grupos || 32), 1), 200);
    const prefixo = String(req.body?.prefixo || 'A').trim().toUpperCase();
    const excluirTesteAlfa = req.body?.excluir_teste_alfa !== false;

    let query = 'SELECT id, categoria FROM pontos WHERE cidade_id = ? AND ativo = ?';
    if (excluirTesteAlfa) {
      query += " AND lower(categoria) NOT LIKE '%teste alfa%'";
    }
    query += ' ORDER BY categoria ASC, id ASC';
    const pontos = (await database.all(query, [cidadeId, boolVal(true)])) as Array<{ id: number; categoria: string }>;

    if (pontos.length < quantidadeGrupos) {
      res.status(400).json({ erro: 'Quantidade de pontos insuficiente para o número de grupos solicitado.' });
      return;
    }

    await withTransaction(async (tx) => {
      await tx.run('UPDATE pontos SET grupo_id = NULL WHERE cidade_id = ?', [cidadeId]);
      await tx.run('DELETE FROM grupos_pontos WHERE cidade_id = ?', [cidadeId]);

      const grupoIds: number[] = [];
      for (let i = 1; i <= quantidadeGrupos; i++) {
        const nomeGrupo = `${prefixo}.${String(i).padStart(3, '0')}`;
        const info = await tx.run('INSERT INTO grupos_pontos (cidade_id, nome) VALUES (?, ?)', [cidadeId, nomeGrupo]);
        grupoIds.push(info.lastInsertRowid);
      }

      for (let idx = 0; idx < pontos.length; idx++) {
        const gid = grupoIds[idx % quantidadeGrupos];
        await tx.run('UPDATE pontos SET grupo_id = ? WHERE id = ?', [gid, pontos[idx].id]);
      }

      await tx.run("UPDATE cidades SET distribuicao_grupos_em = datetime('now', 'localtime') WHERE id = ?", [cidadeId]);
    });

    const cidadeAtualizada = await database.get('SELECT distribuicao_grupos_em FROM cidades WHERE id = ?', [cidadeId]);
    const grupos = await database.all(
      `
      SELECT g.*, (SELECT COUNT(*) FROM pontos p WHERE p.grupo_id = g.id) AS total_pontos
      FROM grupos_pontos g WHERE g.cidade_id = ? ORDER BY g.nome ASC
    `,
      [cidadeId]
    );
    res.json({
      total_grupos: grupos.length,
      total_pontos_distribuidos: pontos.length,
      distribuicao_grupos_em: cidadeAtualizada?.distribuicao_grupos_em || '',
      grupos: grupos.map((g) => ({ ...g, id: Number(g.id), total_pontos: Number(g.total_pontos || 0) })),
    });
  })
);

app.delete(
  '/api/grupos/:id',
  exigirAuth,
  asyncHandler(async (req, res) => {
    const id = Number(req.params.id);
    await database.run('UPDATE pontos SET grupo_id = NULL WHERE grupo_id = ?', [id]);
    await database.run('DELETE FROM grupos_pontos WHERE id = ?', [id]);
    res.json({ ok: true });
  })
);

// ======================== LINGUAGENS E CURADORES ========================

app.get(
  '/api/linguagens',
  exigirAuth,
  asyncHandler(async (_req, res) => {
    const rows = await database.all('SELECT * FROM linguagens ORDER BY nome ASC');
    res.json(rows.map((r) => ({ ...r, id: Number(r.id) })));
  })
);

app.post(
  '/api/linguagens',
  exigirAuth,
  asyncHandler(async (req, res) => {
    const { nome, sigla, especificacoes = '' } = req.body ?? {};
    if (!nome || !sigla) {
      res.status(400).json({ erro: 'Nome e sigla da linguagem são obrigatórios.' });
      return;
    }
    try {
      const info = await database.run('INSERT INTO linguagens (nome, sigla, especificacoes) VALUES (?, ?, ?)', [
        String(nome).trim(),
        String(sigla).trim().toUpperCase(),
        String(especificacoes).trim(),
      ]);
      res.status(201).json(await database.get('SELECT * FROM linguagens WHERE id = ?', [info.lastInsertRowid]));
    } catch (err) {
      if (isUniqueError(err)) {
        res.status(409).json({ erro: 'Já existe uma linguagem com essa sigla.' });
        return;
      }
      throw err;
    }
  })
);

app.delete(
  '/api/linguagens/:id',
  exigirAuth,
  asyncHandler(async (req, res) => {
    await database.run('DELETE FROM linguagens WHERE id = ?', [Number(req.params.id)]);
    res.json({ ok: true });
  })
);

app.get(
  '/api/curadores',
  exigirAuth,
  asyncHandler(async (_req, res) => {
    const rows = await database.all('SELECT * FROM curadores ORDER BY nome ASC');
    res.json(rows.map((r) => ({ ...r, id: Number(r.id), linguagens: safeJsonArray(r.linguagens_json) })));
  })
);

app.post(
  '/api/curadores',
  exigirAuth,
  asyncHandler(async (req, res) => {
    const { nome, email = '', minibio = '', linguagens = [] } = req.body ?? {};
    if (!nome) {
      res.status(400).json({ erro: 'Nome do curador é obrigatório.' });
      return;
    }
    const info = await database.run('INSERT INTO curadores (nome, email, minibio, linguagens_json) VALUES (?, ?, ?, ?)', [
      String(nome).trim(),
      String(email).trim(),
      String(minibio).trim(),
      JSON.stringify(linguagens),
    ]);
    const created = await database.get('SELECT * FROM curadores WHERE id = ?', [info.lastInsertRowid]);
    res.status(201).json({ ...created, id: Number(created.id), linguagens: safeJsonArray(created.linguagens_json) });
  })
);

app.delete(
  '/api/curadores/:id',
  exigirAuth,
  asyncHandler(async (req, res) => {
    await database.run('DELETE FROM curadores WHERE id = ?', [Number(req.params.id)]);
    res.json({ ok: true });
  })
);

// ======================== MOSTRAS (CURADORIAS) E RODADAS ========================

app.get(
  '/api/cidades/:cidadeId/mostras',
  exigirAuth,
  asyncHandler(async (req, res) => {
    const cidadeId = Number(req.params.cidadeId);
    const rows = await database.all(
      `
      SELECT m.*,
        l1.nome AS linguagem_1_nome, l1.sigla AS linguagem_1_sigla,
        l2.nome AS linguagem_2_nome, l2.sigla AS linguagem_2_sigla,
        (SELECT COUNT(*) FROM rodadas r WHERE r.mostra_id = m.id) AS total_rodadas,
        (SELECT COUNT(*) FROM mostra_artistas ma WHERE ma.mostra_id = m.id) AS total_artistas
      FROM mostras m
      LEFT JOIN linguagens l1 ON l1.id = m.linguagem_1_id
      LEFT JOIN linguagens l2 ON l2.id = m.linguagem_2_id
      WHERE m.cidade_id = ?
      ORDER BY m.numero DESC, m.id DESC
    `,
      [cidadeId]
    );
    res.json(
      rows.map((r) => ({
        ...r,
        id: Number(r.id),
        total_rodadas: Number(r.total_rodadas || 0),
        total_artistas: Number(r.total_artistas || 0),
        curadores: safeJsonArray(r.curadores_json),
      }))
    );
  })
);

app.get(
  '/api/mostras/:id',
  exigirAuth,
  asyncHandler(async (req, res) => {
    const id = Number(req.params.id);
    const mostra = await database.get(
      `
      SELECT m.*,
        l1.nome AS linguagem_1_nome, l1.sigla AS linguagem_1_sigla,
        l2.nome AS linguagem_2_nome, l2.sigla AS linguagem_2_sigla
      FROM mostras m
      LEFT JOIN linguagens l1 ON l1.id = m.linguagem_1_id
      LEFT JOIN linguagens l2 ON l2.id = m.linguagem_2_id
      WHERE m.id = ?
    `,
      [id]
    );
    if (!mostra) {
      res.status(404).json({ erro: 'Mostra não encontrada.' });
      return;
    }
    const rodadas = await database.all('SELECT * FROM rodadas WHERE mostra_id = ? ORDER BY numero ASC', [id]);
    const artistas = await database.all(
      `
      SELECT a.*, l.nome AS linguagem_nome, l.sigla AS linguagem_sigla,
        (SELECT COUNT(*) FROM obras o WHERE o.artista_id = a.id) AS total_obras
      FROM mostra_artistas ma
      JOIN artistas a ON a.id = ma.artista_id
      LEFT JOIN linguagens l ON l.id = a.linguagem_id
      WHERE ma.mostra_id = ?
      ORDER BY a.nome_artistico ASC
    `,
      [id]
    );
    const totalProgramacao = Number(
      (await database.get('SELECT COUNT(*) AS n FROM programacao_rodadas WHERE mostra_id = ?', [id]))?.n || 0
    );

    res.json({
      ...mostra,
      id: Number(mostra.id),
      curadores: safeJsonArray(mostra.curadores_json),
      rodadas: rodadas.map((r) => ({ ...r, id: Number(r.id) })),
      artistas,
      total_programacao: totalProgramacao,
    });
  })
);

app.post(
  '/api/cidades/:cidadeId/mostras',
  exigirAuth,
  asyncHandler(async (req, res) => {
    const cidadeId = Number(req.params.cidadeId);
    const {
      titulo,
      codigo,
      numero = 1,
      data_inicio,
      data_fim,
      linguagem_1_id,
      linguagem_2_id = null,
      observacoes_linguagem = '',
      curadores = [],
      total_rodadas = 13,
      status = 'ativa',
    } = req.body ?? {};

    if (!titulo || !codigo || !data_inicio || !linguagem_1_id) {
      res.status(400).json({ erro: 'Título, código, data de início e pelo menos 1 linguagem são obrigatórios.' });
      return;
    }

    const numRodadas = Math.min(Math.max(Number(total_rodadas) || 13, 1), 26);
    const inicioDate = parseLocalDate(String(data_inicio));
    const fimDate = data_fim ? parseLocalDate(String(data_fim)) : addDays(inicioDate, numRodadas * 7 - 1);

    try {
      const mostraId = await withTransaction(async (tx) => {
        if (status === 'ativa') {
          await tx.run("UPDATE mostras SET status = 'encerrada' WHERE cidade_id = ? AND status = 'ativa'", [cidadeId]);
        }
        const info = await tx.run(
          `
        INSERT INTO mostras
          (cidade_id, titulo, codigo, numero, status, data_inicio, data_fim, linguagem_1_id, linguagem_2_id, observacoes_linguagem, curadores_json)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `,
          [
            cidadeId,
            String(titulo).trim(),
            String(codigo).trim().toUpperCase(),
            Number(numero),
            status,
            formatDate(inicioDate),
            formatDate(fimDate),
            Number(linguagem_1_id),
            linguagem_2_id ? Number(linguagem_2_id) : null,
            String(observacoes_linguagem).trim(),
            JSON.stringify(curadores),
          ]
        );
        const mid = info.lastInsertRowid;
        const shortCode = String(codigo).trim().toUpperCase().split(' ')[0] || 'M01';
        for (let i = 0; i < numRodadas; i++) {
          const rIni = addDays(inicioDate, i * 7);
          const rFim = addDays(rIni, 6);
          const rCod = `${String(i + 1).padStart(2, '0')}-${numRodadas}/${shortCode}`;
          await tx.run(
            'INSERT INTO rodadas (mostra_id, numero, codigo, data_inicio, data_fim, status) VALUES (?, ?, ?, ?, ?, ?)',
            [mid, i + 1, rCod, formatDate(rIni), formatDate(rFim), i === 0 ? 'ativa' : 'agendada']
          );
        }
        return mid;
      });

      const created = await database.get('SELECT * FROM mostras WHERE id = ?', [mostraId]);
      const rodadas = await database.all('SELECT * FROM rodadas WHERE mostra_id = ? ORDER BY numero ASC', [mostraId]);
      res.status(201).json({ ...created, rodadas });
    } catch (err: any) {
      if (isUniqueError(err)) {
        res.status(409).json({ erro: 'Já existe uma Mostra com esse código.' });
        return;
      }
      throw err;
    }
  })
);

app.put(
  '/api/mostras/:id',
  exigirAuth,
  asyncHandler(async (req, res) => {
    const id = Number(req.params.id);
    const atual = await database.get('SELECT * FROM mostras WHERE id = ?', [id]);
    if (!atual) {
      res.status(404).json({ erro: 'Mostra não encontrada.' });
      return;
    }
    const { titulo, data_inicio, data_fim, curadores, observacoes_linguagem, status } = req.body ?? {};
    await database.run(
      `UPDATE mostras SET titulo = ?, data_inicio = ?, data_fim = ?, curadores_json = ?, observacoes_linguagem = ?, status = ? WHERE id = ?`,
      [
        titulo ?? atual.titulo,
        data_inicio ?? atual.data_inicio,
        data_fim ?? atual.data_fim,
        curadores ? JSON.stringify(curadores) : atual.curadores_json,
        observacoes_linguagem ?? atual.observacoes_linguagem,
        status ?? atual.status,
        id,
      ]
    );
    res.json(await database.get('SELECT * FROM mostras WHERE id = ?', [id]));
  })
);

app.delete(
  '/api/mostras/:id',
  exigirAuth,
  asyncHandler(async (req, res) => {
    await database.run('DELETE FROM mostras WHERE id = ?', [Number(req.params.id)]);
    res.json({ ok: true });
  })
);

// ======================== ARTISTAS E OBRAS (B.O.A. — VALIDAÇÃO 4 + 1 BÔNUS) ========================

app.get(
  '/api/artistas',
  exigirAuth,
  asyncHandler(async (req, res) => {
    const { linguagem_id, mostra_id } = req.query as Record<string, string>;
    let sql = `
    SELECT a.*, l.nome AS linguagem_nome, l.sigla AS linguagem_sigla
    FROM artistas a
    LEFT JOIN linguagens l ON l.id = a.linguagem_id
  `;
    const where: string[] = [];
    const params: any[] = [];

    if (mostra_id) {
      sql += ' JOIN mostra_artistas ma ON ma.artista_id = a.id ';
      where.push('ma.mostra_id = ?');
      params.push(Number(mostra_id));
    }
    if (linguagem_id && linguagem_id !== 'TODAS') {
      where.push('a.linguagem_id = ?');
      params.push(Number(linguagem_id));
    }
    if (where.length) sql += ' WHERE ' + where.join(' AND ');
    sql += ' ORDER BY a.nome_artistico ASC';

    const artistas = await database.all(sql, params);
    const obrasAll = await database.all('SELECT * FROM obras ORDER BY artista_id ASC, ordem ASC');
    const porArtista = new Map<number, any[]>();
    for (const o of obrasAll) {
      const aid = Number(o.artista_id);
      if (!porArtista.has(aid)) porArtista.set(aid, []);
      porArtista.get(aid)!.push({ ...o, id: Number(o.id), eh_bonus: o.eh_bonus ? 1 : 0 });
    }

    res.json(
      artistas.map((a) => ({
        ...a,
        id: Number(a.id),
        dominio_publico: a.dominio_publico ? 1 : 0,
        ativo: a.ativo ? 1 : 0,
        obras: porArtista.get(Number(a.id)) || [],
      }))
    );
  })
);

app.post(
  '/api/artistas',
  exigirAuth,
  asyncHandler(async (req, res) => {
    const {
      nome_completo,
      nome_artistico,
      dominio_publico = false,
      ativo = true,
      cidade_origem = '',
      data_nascimento = '',
      data_falecimento = '',
      linguagem_id,
      minibio = '',
      foto_url = '',
      mostra_id = null,
      obras = [],
    } = req.body ?? {};

    if (!nome_completo || !nome_artistico || !linguagem_id) {
      res.status(400).json({ erro: 'Nome completo, nome artístico e linguagem são obrigatórios.' });
      return;
    }

    if (!Array.isArray(obras) || obras.length !== 5) {
      res.status(400).json({
        erro: `Cada artista deve possuir exatamente 5 obras (4 regulares + 1 Obra Bônus). Enviadas: ${Array.isArray(obras) ? obras.length : 0}.`,
      });
      return;
    }
    const bonusCount = obras.filter((o: any) => Boolean(o.eh_bonus)).length;
    if (bonusCount !== 1) {
      res.status(400).json({ erro: 'É obrigatório marcar exatamente 1 obra como "Obra Bônus".' });
      return;
    }
    if (obras.some((o: any) => !String(o.titulo || '').trim())) {
      res.status(400).json({ erro: 'Todas as 5 obras devem ter um título preenchido.' });
      return;
    }

    const artistaId = await withTransaction(async (tx) => {
      const info = await tx.run(
        `
        INSERT INTO artistas
          (nome_completo, nome_artistico, dominio_publico, ativo, cidade_origem, data_nascimento, data_falecimento, linguagem_id, minibio, foto_url)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `,
        [
          String(nome_completo).trim(),
          String(nome_artistico).trim(),
          boolVal(dominio_publico),
          boolVal(ativo),
          String(cidade_origem).trim(),
          String(data_nascimento).trim(),
          String(data_falecimento).trim(),
          Number(linguagem_id),
          String(minibio).trim(),
          String(foto_url).trim(),
        ]
      );
      const aid = info.lastInsertRowid;
      if (mostra_id) {
        await tx.run('INSERT INTO mostra_artistas (mostra_id, artista_id) VALUES (?, ?) ON CONFLICT DO NOTHING', [
          Number(mostra_id),
          aid,
        ]);
      }

      for (let idx = 0; idx < obras.length; idx++) {
        const o = obras[idx];
        await tx.run(
          `INSERT INTO obras (artista_id, titulo, subtitulo, descricao, dominio_publico, tipo_midia, eh_bonus, arquivo_url, ordem)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [
            aid,
            String(o.titulo).trim(),
            String(o.subtitulo || '').trim(),
            String(o.descricao || '').trim(),
            boolVal(o.dominio_publico !== undefined ? o.dominio_publico : dominio_publico),
            String(o.tipo_midia || 'imagem'),
            boolVal(o.eh_bonus),
            String(o.arquivo_url || '').trim(),
            idx + 1,
          ]
        );
      }
      return aid;
    });

    const created = await database.get('SELECT * FROM artistas WHERE id = ?', [artistaId]);
    const obrasCriadas = await database.all('SELECT * FROM obras WHERE artista_id = ? ORDER BY ordem ASC', [artistaId]);
    res.status(201).json({ ...created, obras: obrasCriadas });
  })
);

app.post(
  '/api/mostras/:mostraId/artistas/:artistaId',
  exigirAuth,
  asyncHandler(async (req, res) => {
    await database.run('INSERT INTO mostra_artistas (mostra_id, artista_id) VALUES (?, ?) ON CONFLICT DO NOTHING', [
      Number(req.params.mostraId),
      Number(req.params.artistaId),
    ]);
    res.json({ ok: true });
  })
);

app.put(
  '/api/artistas/:id',
  exigirAuth,
  asyncHandler(async (req, res) => {
    const id = Number(req.params.id);
    const atual = await database.get('SELECT * FROM artistas WHERE id = ?', [id]);
    if (!atual) {
      res.status(404).json({ erro: 'Artista não encontrado.' });
      return;
    }

    const {
      nome_completo,
      nome_artistico,
      dominio_publico,
      ativo,
      cidade_origem,
      data_nascimento,
      data_falecimento,
      linguagem_id,
      minibio,
      foto_url,
      obras,
    } = req.body ?? {};

    if (Array.isArray(obras)) {
      if (obras.length > 0) {
        const bonusCount = obras.filter((o: any) => Boolean(o.eh_bonus)).length;
        if (bonusCount !== 1) {
          res.status(400).json({ erro: 'É obrigatório manter exatamente 1 obra marcada como "Obra Bônus".' });
          return;
        }
        if (obras.some((o: any) => !String(o.titulo || '').trim())) {
          res.status(400).json({ erro: 'Todas as obras devem ter um título preenchido.' });
          return;
        }
      }
    }

    await withTransaction(async (tx) => {
      await tx.run(
        `UPDATE artistas
         SET nome_completo = ?, nome_artistico = ?, dominio_publico = ?, ativo = ?,
             cidade_origem = ?, data_nascimento = ?, data_falecimento = ?,
             linguagem_id = ?, minibio = ?, foto_url = ?
         WHERE id = ?`,
        [
          nome_completo !== undefined ? String(nome_completo).trim() : atual.nome_completo,
          nome_artistico !== undefined ? String(nome_artistico).trim() : atual.nome_artistico,
          dominio_publico !== undefined ? boolVal(dominio_publico) : atual.dominio_publico,
          ativo !== undefined ? boolVal(ativo) : atual.ativo,
          cidade_origem !== undefined ? String(cidade_origem).trim() : atual.cidade_origem,
          data_nascimento !== undefined ? String(data_nascimento).trim() : atual.data_nascimento,
          data_falecimento !== undefined ? String(data_falecimento).trim() : atual.data_falecimento,
          linguagem_id !== undefined && Number(linguagem_id) > 0 ? Number(linguagem_id) : atual.linguagem_id,
          minibio !== undefined ? String(minibio).trim() : atual.minibio,
          foto_url !== undefined ? String(foto_url).trim() : atual.foto_url,
          id,
        ]
      );

      if (Array.isArray(obras)) {
        for (const o of obras) {
          if (!o?.id) continue;
          await tx.run(
            `UPDATE obras
             SET titulo = ?, tipo_midia = ?, eh_bonus = ?, arquivo_url = ?
             WHERE id = ? AND artista_id = ?`,
            [
              String(o.titulo || '').trim(),
              String(o.tipo_midia || 'imagem').trim(),
              boolVal(o.eh_bonus),
              String(o.arquivo_url || '').trim(),
              Number(o.id),
              id,
            ]
          );
        }
      }
    });

    const atualizado = await database.get('SELECT * FROM artistas WHERE id = ?', [id]);
    const obrasAtualizadas = await database.all('SELECT * FROM obras WHERE artista_id = ? ORDER BY ordem ASC', [id]);
    res.json({ ...atualizado, obras: obrasAtualizadas });
  })
);

app.delete(
  '/api/artistas/:id',
  exigirAuth,
  asyncHandler(async (req, res) => {
    await database.run('DELETE FROM artistas WHERE id = ?', [Number(req.params.id)]);
    res.json({ ok: true });
  })
);

app.patch(
  '/api/obras/:id',
  exigirAuth,
  asyncHandler(async (req, res) => {
    const id = Number(req.params.id);
    const atual = await database.get('SELECT * FROM obras WHERE id = ?', [id]);
    if (!atual) {
      res.status(404).json({ erro: 'Obra não encontrada.' });
      return;
    }
    const { titulo, subtitulo, descricao, tipo_midia, arquivo_url } = req.body ?? {};
    await database.run(
      `UPDATE obras
       SET titulo = ?, subtitulo = ?, descricao = ?, tipo_midia = ?, arquivo_url = ?
       WHERE id = ?`,
      [
        titulo !== undefined ? String(titulo).trim() : atual.titulo,
        subtitulo !== undefined ? String(subtitulo).trim() : atual.subtitulo,
        descricao !== undefined ? String(descricao).trim() : atual.descricao,
        tipo_midia !== undefined ? String(tipo_midia).trim() : atual.tipo_midia,
        arquivo_url !== undefined ? String(arquivo_url).trim() : atual.arquivo_url,
        id,
      ]
    );
    res.json(await database.get('SELECT * FROM obras WHERE id = ?', [id]));
  })
);

// ======================== PROGRAMAÇÃO (RODADA × GRUPO × ARTISTA) ========================

app.get(
  '/api/mostras/:mostraId/programacao',
  exigirAuth,
  asyncHandler(async (req, res) => {
    const mostraId = Number(req.params.mostraId);
    const rodadaId = req.query.rodada_id ? Number(req.query.rodada_id) : null;

    let sql = `
    SELECT pr.*, r.numero AS rodada_numero, r.codigo AS rodada_codigo, r.data_inicio, r.data_fim,
      g.nome AS grupo_nome,
      (SELECT COUNT(*) FROM pontos p WHERE p.grupo_id = g.id) AS total_pontos_grupo,
      a.nome_artistico, l.sigla AS linguagem_sigla, l.nome AS linguagem_nome
    FROM programacao_rodadas pr
    JOIN rodadas r ON r.id = pr.rodada_id
    JOIN grupos_pontos g ON g.id = pr.grupo_id
    JOIN artistas a ON a.id = pr.artista_id
    LEFT JOIN linguagens l ON l.id = a.linguagem_id
    WHERE pr.mostra_id = ?
  `;
    const params: any[] = [mostraId];
    if (rodadaId) {
      sql += ' AND pr.rodada_id = ?';
      params.push(rodadaId);
    }
    sql += ' ORDER BY r.numero ASC, g.nome ASC';

    const rows = await database.all(sql, params);
    res.json(rows.map((r) => ({ ...r, id: Number(r.id), total_pontos_grupo: Number(r.total_pontos_grupo || 0) })));
  })
);

app.post(
  '/api/mostras/:mostraId/programacao/auto-gerar',
  exigirAuth,
  asyncHandler(async (req, res) => {
    const mostraId = Number(req.params.mostraId);
    const mostra = await database.get('SELECT * FROM mostras WHERE id = ?', [mostraId]);
    if (!mostra) {
      res.status(404).json({ erro: 'Mostra não encontrada.' });
      return;
    }

    const jaTemProgramacao = Number(
      (await database.get('SELECT COUNT(*) AS n FROM programacao_rodadas WHERE mostra_id = ?', [mostraId]))?.n || 0
    );
    if (mostra.status === 'ativa' && jaTemProgramacao > 0) {
      res.status(409).json({
        erro: 'Rodízio travado: esta Mostra já está ativa com programação em andamento. Use o ajuste manual se precisar alterar um vínculo específico.',
      });
      return;
    }

    const rodadas = await database.all('SELECT id, numero FROM rodadas WHERE mostra_id = ? ORDER BY numero ASC', [mostraId]);
    const grupos = await database.all('SELECT id, nome FROM grupos_pontos WHERE cidade_id = ? ORDER BY nome ASC', [
      mostra.cidade_id,
    ]);
    let artistas = await database.all(
      'SELECT a.id FROM mostra_artistas ma JOIN artistas a ON a.id = ma.artista_id WHERE ma.mostra_id = ? AND a.ativo = ? ORDER BY a.id ASC',
      [mostraId, boolVal(true)]
    );

    if (artistas.length === 0) {
      artistas = await database.all('SELECT id FROM artistas WHERE ativo = ? ORDER BY id ASC', [boolVal(true)]);
    }

    if (rodadas.length === 0 || grupos.length === 0 || artistas.length === 0) {
      res.status(400).json({ erro: 'É necessário ter rodadas, grupos de pontos e artistas cadastrados para gerar o rodízio.' });
      return;
    }

    const paresPorRodada = Math.min(grupos.length, artistas.length);
    await withTransaction(async (tx) => {
      await tx.run('DELETE FROM programacao_rodadas WHERE mostra_id = ?', [mostraId]);
      for (let rIdx = 0; rIdx < rodadas.length; rIdx++) {
        const rodada = rodadas[rIdx];
        for (let i = 0; i < paresPorRodada; i++) {
          const grupo = grupos[(i + rIdx) % grupos.length];
          const artista = artistas[i];
          await tx.run(
            'INSERT INTO programacao_rodadas (mostra_id, rodada_id, grupo_id, artista_id) VALUES (?, ?, ?, ?)',
            [mostraId, rodada.id, grupo.id, artista.id]
          );
        }
      }
    });

    res.json({
      ok: true,
      rodadas: rodadas.length,
      alocacoes_por_rodada: paresPorRodada,
      total_alocacoes: rodadas.length * paresPorRodada,
    });
  })
);

app.post(
  '/api/mostras/:mostraId/programacao',
  exigirAuth,
  asyncHandler(async (req, res) => {
    const mostraId = Number(req.params.mostraId);
    const { rodada_id, grupo_id, artista_id } = req.body ?? {};
    if (!rodada_id || !grupo_id || !artista_id) {
      res.status(400).json({ erro: 'Selecione rodada, grupo de pontos e artista.' });
      return;
    }
    await database.run('DELETE FROM programacao_rodadas WHERE rodada_id = ? AND (grupo_id = ? OR artista_id = ?)', [
      Number(rodada_id),
      Number(grupo_id),
      Number(artista_id),
    ]);
    const info = await database.run(
      'INSERT INTO programacao_rodadas (mostra_id, rodada_id, grupo_id, artista_id) VALUES (?, ?, ?, ?)',
      [mostraId, Number(rodada_id), Number(grupo_id), Number(artista_id)]
    );
    res.status(201).json({ id: info.lastInsertRowid });
  })
);

// ======================== PARCEIROS, PRÊMIOS E ANÚNCIOS RESERVA ========================

app.get(
  '/api/tipos-parceiro',
  exigirAuth,
  asyncHandler(async (_req, res) => {
    res.json(await database.all('SELECT * FROM tipos_parceiro ORDER BY nome ASC'));
  })
);

app.post(
  '/api/tipos-parceiro',
  exigirAuth,
  asyncHandler(async (req, res) => {
    const nome = String(req.body?.nome || '').trim();
    if (!nome) {
      res.status(400).json({ erro: 'Informe o tipo de parceiro.' });
      return;
    }
    try {
      const info = await database.run('INSERT INTO tipos_parceiro (nome) VALUES (?)', [nome]);
      res.status(201).json(await database.get('SELECT * FROM tipos_parceiro WHERE id = ?', [info.lastInsertRowid]));
    } catch (err) {
      if (isUniqueError(err)) {
        res.status(409).json({ erro: 'Esse tipo de parceiro já existe.' });
        return;
      }
      throw err;
    }
  })
);

app.get(
  '/api/cidades/:cidadeId/parceiros',
  exigirAuth,
  asyncHandler(async (req, res) => {
    const rows = await database.all(
      `
      SELECT pa.*, tp.nome AS tipo_nome
      FROM parceiros pa
      LEFT JOIN tipos_parceiro tp ON tp.id = pa.tipo_parceiro_id
      WHERE pa.cidade_id = ?
      ORDER BY pa.nome ASC
    `,
      [Number(req.params.cidadeId)]
    );
    res.json(rows.map((r) => ({ ...r, id: Number(r.id) })));
  })
);

app.post(
  '/api/cidades/:cidadeId/parceiros',
  exigirAuth,
  asyncHandler(async (req, res) => {
    const cidadeId = Number(req.params.cidadeId);
    const { nome, tipo_parceiro_id, email = '', telefone = '', data_assinatura = '', data_renovacao = '' } = req.body ?? {};
    if (!nome) {
      res.status(400).json({ erro: 'Nome do parceiro é obrigatório.' });
      return;
    }
    const info = await database.run(
      `INSERT INTO parceiros (cidade_id, nome, tipo_parceiro_id, email, telefone, data_assinatura, data_renovacao)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [cidadeId, String(nome).trim(), tipo_parceiro_id ? Number(tipo_parceiro_id) : null, email, telefone, data_assinatura, data_renovacao]
    );
    res.status(201).json(await database.get('SELECT * FROM parceiros WHERE id = ?', [info.lastInsertRowid]));
  })
);

app.delete(
  '/api/parceiros/:id',
  exigirAuth,
  asyncHandler(async (req, res) => {
    await database.run('DELETE FROM parceiros WHERE id = ?', [Number(req.params.id)]);
    res.json({ ok: true });
  })
);

app.get(
  '/api/mostras/:mostraId/premios',
  exigirAuth,
  asyncHandler(async (req, res) => {
    const rows = await database.all(
      `
      SELECT pr.*, pa.nome AS parceiro_nome, r.codigo AS rodada_codigo, r.numero AS rodada_numero
      FROM premios pr
      LEFT JOIN parceiros pa ON pa.id = pr.parceiro_id
      LEFT JOIN rodadas r ON r.id = pr.rodada_id
      WHERE pr.mostra_id = ?
      ORDER BY COALESCE(r.numero, 999) ASC, pr.id DESC
    `,
      [Number(req.params.mostraId)]
    );
    res.json(rows.map((r) => ({ ...r, id: Number(r.id), pontos_alocados: safeJsonArray(r.pontos_alocados_json) })));
  })
);

app.post(
  '/api/mostras/:mostraId/premios',
  exigirAuth,
  asyncHandler(async (req, res) => {
    const mostraId = Number(req.params.mostraId);
    const {
      rodada_id = null,
      parceiro_id = null,
      nome,
      descricao = '',
      percentual_troca = 70,
      custo_pontos = 300,
      estoque_total = 5,
      resgate_imediato = false,
      anuncio_url = '',
      pontos_alocados = [],
    } = req.body ?? {};

    if (!nome) {
      res.status(400).json({ erro: 'Nome do prêmio é obrigatório.' });
      return;
    }

    const custoNorm = Math.max(10, Number(custo_pontos || 300));
    const estoqueNorm = Math.max(1, Number(estoque_total || 5));

    const premioId = await withTransaction(async (tx) => {
      const info = await tx.run(
        `INSERT INTO premios (mostra_id, rodada_id, parceiro_id, nome, descricao, percentual_troca, custo_pontos, estoque_total, estoque_disponivel, resgate_imediato, anuncio_url, pontos_alocados_json)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          mostraId,
          rodada_id ? Number(rodada_id) : null,
          parceiro_id ? Number(parceiro_id) : null,
          String(nome).trim(),
          String(descricao).trim(),
          Number(percentual_troca),
          custoNorm,
          estoqueNorm,
          estoqueNorm,
          boolVal(resgate_imediato),
          String(anuncio_url).trim(),
          JSON.stringify(pontos_alocados),
        ]
      );

      if (rodada_id && Array.isArray(pontos_alocados) && pontos_alocados.length > 0) {
        for (const pid of pontos_alocados) {
          await tx.run(
            `INSERT INTO reservas_pontos (ponto_id, rodada_id, origem, entidade_id, status, anuncio_url)
             VALUES (?, ?, 'parceiro', ?, 'confirmado', ?)
             ON CONFLICT (ponto_id, rodada_id) DO UPDATE
             SET origem = EXCLUDED.origem, entidade_id = EXCLUDED.entidade_id, status = EXCLUDED.status, anuncio_url = EXCLUDED.anuncio_url`,
            [Number(pid), Number(rodada_id), Number(parceiro_id || 0), String(anuncio_url || '')]
          );
        }
      }
      return info.lastInsertRowid;
    });

    res.status(201).json(await database.get('SELECT * FROM premios WHERE id = ?', [premioId]));
  })
);

app.delete(
  '/api/premios/:id',
  exigirAuth,
  asyncHandler(async (req, res) => {
    await database.run('DELETE FROM premios WHERE id = ?', [Number(req.params.id)]);
    res.json({ ok: true });
  })
);

app.get(
  '/api/anuncios-reserva',
  exigirAuth,
  asyncHandler(async (_req, res) => {
    res.json(await database.all('SELECT * FROM anuncios_reserva ORDER BY id DESC'));
  })
);

app.post(
  '/api/anuncios-reserva',
  exigirAuth,
  asyncHandler(async (req, res) => {
    const {
      cidade_id = null,
      titulo,
      tipo = 'institucional_artdoor',
      arquivo_url = '',
      cta_url = 'https://www.artdoor.com.br',
      ativo = true,
    } = req.body ?? {};
    if (!titulo) {
      res.status(400).json({ erro: 'Título do anúncio reserva é obrigatório.' });
      return;
    }
    const info = await database.run(
      'INSERT INTO anuncios_reserva (cidade_id, titulo, tipo, arquivo_url, cta_url, ativo) VALUES (?, ?, ?, ?, ?, ?)',
      [cidade_id ? Number(cidade_id) : null, String(titulo).trim(), tipo, arquivo_url, cta_url, boolVal(ativo)]
    );
    res.status(201).json(await database.get('SELECT * FROM anuncios_reserva WHERE id = ?', [info.lastInsertRowid]));
  })
);

app.delete(
  '/api/anuncios-reserva/:id',
  exigirAuth,
  asyncHandler(async (req, res) => {
    await database.run('DELETE FROM anuncios_reserva WHERE id = ?', [Number(req.params.id)]);
    res.json({ ok: true });
  })
);

// ======================== PONTUAÇÃO FLEXÍVEL & EXTRATO AUDITÁVEL (LEDGER) ========================

app.get(
  '/api/regras-pontuacao',
  exigirAuth,
  asyncHandler(async (_req, res) => {
    const rows = await database.all('SELECT * FROM regras_pontuacao ORDER BY tipo ASC, id ASC');
    res.json(
      rows.map((r) => ({
        ...r,
        id: Number(r.id),
        pontos: Number(r.pontos),
        multiplicador_primeiro_clique: Number(r.multiplicador_primeiro_clique),
        ativo: r.ativo ? 1 : 0,
      }))
    );
  })
);

app.post(
  '/api/regras-pontuacao',
  exigirAuth,
  asyncHandler(async (req, res) => {
    const {
      codigo,
      nome,
      descricao = '',
      pontos = 10,
      multiplicador_primeiro_clique = 1,
      limite_por_obra = null,
      tipo = 'missao',
      vigencia_futura = 'Próxima rodada',
    } = req.body ?? {};

    if (!nome) {
      res.status(400).json({ erro: 'Nome da ação pontuável é obrigatório.' });
      return;
    }
    const cod = String(codigo || nome).trim().toUpperCase().replace(/[^A-Z0-9]+/g, '_');
    try {
      const info = await database.run(
        `INSERT INTO regras_pontuacao (codigo, nome, descricao, pontos, multiplicador_primeiro_clique, limite_por_obra, tipo, vigencia_futura)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          cod,
          String(nome).trim(),
          String(descricao).trim(),
          Number(pontos),
          Number(multiplicador_primeiro_clique),
          limite_por_obra !== null && limite_por_obra !== '' ? Number(limite_por_obra) : null,
          tipo,
          vigencia_futura,
        ]
      );
      res.status(201).json(await database.get('SELECT * FROM regras_pontuacao WHERE id = ?', [info.lastInsertRowid]));
    } catch (err) {
      if (isUniqueError(err)) {
        res.status(409).json({ erro: 'Já existe uma regra com esse código.' });
        return;
      }
      throw err;
    }
  })
);

app.put(
  '/api/regras-pontuacao/:id',
  exigirAuth,
  asyncHandler(async (req, res) => {
    const id = Number(req.params.id);
    const atual = await database.get('SELECT * FROM regras_pontuacao WHERE id = ?', [id]);
    if (!atual) {
      res.status(404).json({ erro: 'Regra não encontrada.' });
      return;
    }
    const { nome, descricao, pontos, multiplicador_primeiro_clique, limite_por_obra, ativo, vigencia_futura } = req.body ?? {};
    await database.run(
      `UPDATE regras_pontuacao SET
        nome = ?, descricao = ?, pontos = ?, multiplicador_primeiro_clique = ?,
        limite_por_obra = ?, ativo = ?, vigencia_futura = ?, atualizado_em = datetime('now')
       WHERE id = ?`,
      [
        nome ?? atual.nome,
        descricao ?? atual.descricao,
        pontos !== undefined ? Number(pontos) : Number(atual.pontos),
        multiplicador_primeiro_clique !== undefined
          ? Number(multiplicador_primeiro_clique)
          : Number(atual.multiplicador_primeiro_clique),
        limite_por_obra !== undefined
          ? limite_por_obra === null || limite_por_obra === ''
            ? null
            : Number(limite_por_obra)
          : atual.limite_por_obra,
        ativo !== undefined ? boolVal(ativo) : boolVal(atual.ativo),
        vigencia_futura ?? atual.vigencia_futura,
        id,
      ]
    );
    res.json(await database.get('SELECT * FROM regras_pontuacao WHERE id = ?', [id]));
  })
);

// ======================== MODERAÇÃO DE FOTOS COM PRÊMIOS (OPÇÃO A + LGPD) ========================

app.get(
  '/api/fotos-premios',
  exigirAuth,
  asyncHandler(async (_req, res) => {
    const rows = await database.all(
      `SELECT fp.*, j.nome AS jogador_nome, j.email AS jogador_email, rp.codigo_voucher
       FROM fotos_premios fp
       JOIN jogadores j ON j.id = fp.jogador_id
       LEFT JOIN resgates_premios rp ON rp.id = fp.resgate_id
       ORDER BY CASE WHEN fp.status = 'pendente' THEN 0 ELSE 1 END ASC, fp.id DESC`
    );
    res.json(
      rows.map((r) => ({
        ...r,
        id: Number(r.id),
        resgate_id: Number(r.resgate_id),
        declarou_maioridade_terceiros: Boolean(r.declarou_maioridade_terceiros),
        autorizou_repost: Boolean(r.autorizou_repost),
        pontos_creditados: Number(r.pontos_creditados || 0),
        visualizacoes: Number(r.visualizacoes || 0),
      }))
    );
  })
);

app.post(
  '/api/fotos-premios/:id/avaliar',
  exigirAuth,
  asyncHandler(async (req, res) => {
    const id = Number(req.params.id);
    const { acao, motivo_recusa = '' } = req.body ?? {};
    if (acao !== 'aprovar' && acao !== 'recusar') {
      res.status(400).json({ erro: 'Informe acao: "aprovar" ou "recusar".' });
      return;
    }

    const foto = await database.get(
      `SELECT fp.*, j.nome AS jogador_nome, j.email AS jogador_email, j.apenas_colecionador
       FROM fotos_premios fp
       JOIN jogadores j ON j.id = fp.jogador_id
       WHERE fp.id = ?`,
      [id]
    );
    if (!foto) {
      res.status(404).json({ erro: 'Envio de foto não encontrado.' });
      return;
    }
    if (foto.status === 'aprovada') {
      res.status(409).json({ erro: 'Esta foto já foi aprovada e pontuada.' });
      return;
    }

    const agoraIso = new Date().toISOString();

    if (acao === 'recusar') {
      const motivoFinal = String(motivo_recusa || 'Foto não atende às diretrizes da campanha ou LGPD.').trim();
      await database.run(
        `UPDATE fotos_premios SET status = 'recusada', motivo_recusa = ?, avaliado_em = ? WHERE id = ?`,
        [motivoFinal, agoraIso, id]
      );
      await database.run(
        `INSERT INTO logs_sistema (canal, titulo, destinatario, mensagem, status)
         VALUES ('PUSH', ?, ?, ?, 'Enfileirado (app/web)')`,
        [
          'Ajuste na foto do prêmio (Artdoor)',
          foto.jogador_email,
          `Sua foto do prêmio "${foto.premio_nome}" não foi aprovada: ${motivoFinal} Você pode enviar uma nova foto pelo App.`,
        ]
      );
      res.json({ ok: true, status: 'recusada', motivo_recusa: motivoFinal });
      return;
    }

    const regra = await database.get("SELECT pontos FROM regras_pontuacao WHERE codigo = 'FOTO_PREMIO_HASHTAG'");
    const pts = foto.apenas_colecionador ? 0 : Number(regra?.pontos ?? 30);
    // LGPD: se o jogador NÃO autorizou repost, define descarte automático da imagem em 30 dias após a aprovação
    const descarteEm = foto.autorizou_repost
      ? null
      : new Date(Date.now() + 30 * 86400 * 1000).toISOString();

    await withTransaction(async (tx) => {
      await tx.run(
        `UPDATE fotos_premios
         SET status = 'aprovada', pontos_creditados = ?, motivo_recusa = '', avaliado_em = ?, descarte_previsto_em = ?
         WHERE id = ?`,
        [pts, agoraIso, descarteEm, id]
      );

      if (pts > 0) {
        await tx.run(
          `INSERT INTO extrato_pontuacao (mostra_id, usuario_nome, usuario_email, tipo_evento, referencia, pontos_delta, status, motivo)
           VALUES (?, ?, ?, 'FOTO_PREMIO_HASHTAG', ?, ?, 'VALIDO', ?)`,
          [
            Number(foto.mostra_id),
            foto.jogador_nome,
            foto.jogador_email,
            `Foto com prêmio (${foto.premio_nome}) • ${foto.hashtag}`,
            pts,
            'Foto com o prêmio validada pela KEN (1× por prêmio)',
          ]
        );
        await tx.run(
          `INSERT INTO logs_sistema (canal, titulo, destinatario, mensagem, status)
           VALUES ('PUSH', ?, ?, ?, 'Enfileirado (app/web)')`,
          [
            `+${pts} pts no Artdoor!`,
            foto.jogador_email,
            `Sua foto com o prêmio "${foto.premio_nome}" (${foto.hashtag}) foi aprovada e você ganhou +${pts} pts!`,
          ]
        );
      }
    });

    res.json({ ok: true, status: 'aprovada', pontos_creditados: pts, descarte_previsto_em: descarteEm });
  })
);

// LGPD: exclusão definitiva do arquivo de imagem preservando apenas o extrato textual da pontuação
app.delete(
  '/api/fotos-premios/:id/descartar-imagem',
  exigirAuth,
  asyncHandler(async (req, res) => {
    const id = Number(req.params.id);
    const foto = await database.get('SELECT * FROM fotos_premios WHERE id = ?', [id]);
    if (!foto) {
      res.status(404).json({ erro: 'Registro não encontrado.' });
      return;
    }
    const url = String(foto.foto_url || '');
    const chave = url.includes('/api/midia/') ? decodeURIComponent(url.split('/api/midia/')[1] || '') : '';
    if (chave) {
      await database.run('DELETE FROM arquivos_midia WHERE chave = ?', [chave]).catch(() => {});
    }
    await database.run("UPDATE fotos_premios SET foto_url = '' WHERE id = ?", [id]);
    res.json({ ok: true, mensagem: 'Imagem descartada definitivamente do armazenamento (LGPD).' });
  })
);

app.get(
  '/api/auditoria/extrato',
  exigirAuth,
  asyncHandler(async (req, res) => {
    const { busca = '', status = 'TODOS' } = req.query as Record<string, string>;
    const where: string[] = ['1=1'];
    const params: any[] = [];
    if (busca.trim()) {
      where.push('(usuario_nome LIKE ? OR usuario_email LIKE ? OR referencia LIKE ? OR tipo_evento LIKE ?)');
      const like = `%${busca.trim()}%`;
      params.push(like, like, like, like);
    }
    if (status !== 'TODOS') {
      where.push('status = ?');
      params.push(status);
    }
    const itens = await database.all(
      `SELECT * FROM extrato_pontuacao WHERE ${where.join(' AND ')} ORDER BY id DESC LIMIT 200`,
      params
    );
    res.json(itens.map((i) => ({ ...i, id: Number(i.id), pontos_delta: Number(i.pontos_delta) })));
  })
);

// ======================== MODERAÇÃO DE CRIATIVOS EM 1 CLIQUE (ADMIN ARTDOOR) ========================

app.get(
  '/api/moderacao/criativos',
  exigirAuth,
  asyncHandler(async (_req, res) => {
    const anunc = await database.all(`
      SELECT ca.id, 'anunciante' AS origem, ca.titulo AS campanha, ca.anuncio_titulo, ca.criativo_url, ca.cta_url,
             ca.status_criativo, ca.status_pagamento, ca.qtd_pontos, ca.valor_total, ca.criado_em,
             ac.nome_fantasia AS entidade_nome, cl.nome_marca AS cliente_nome
      FROM campanhas_anunciantes ca
      JOIN anunciantes_contas ac ON ac.id = ca.conta_id
      LEFT JOIN anunciantes_clientes cl ON cl.id = ca.cliente_id
      ORDER BY ca.id DESC
    `);
    const parcs = await database.all(`
      SELECT cp.id, 'parceiro' AS origem, COALESCE(pr.nome, 'Permuta Cultural') AS campanha, cp.anuncio_titulo, cp.criativo_url, cp.cta_url,
             cp.status_criativo, 'permuta' AS status_pagamento, cp.pontos_ids_json, 0 AS valor_total, cp.criado_em,
             pa.nome AS entidade_nome, '' AS cliente_nome
      FROM campanhas_parceiros cp
      JOIN parceiros pa ON pa.id = cp.parceiro_id
      LEFT JOIN premios pr ON pr.id = cp.premio_id
      ORDER BY cp.id DESC
    `);
    res.json([
      ...anunc.map((a) => ({ ...a, id: Number(a.id), qtd_pontos: Number(a.qtd_pontos || 0) })),
      ...parcs.map((p) => ({ ...p, id: Number(p.id), qtd_pontos: safeJsonArray(p.pontos_ids_json).length })),
    ]);
  })
);

app.post(
  '/api/moderacao/criativos/:origem/:id',
  exigirAuth,
  asyncHandler(async (req, res) => {
    const { origem, id } = req.params;
    const { acao = 'aprovar', motivo = '' } = req.body ?? {};
    const status = acao === 'recusar' ? 'recusado' : 'aprovado';
    const tabela = origem === 'parceiro' ? 'campanhas_parceiros' : 'campanhas_anunciantes';
    await database.run(`UPDATE ${tabela} SET status_criativo = ?, motivo_recusa = ? WHERE id = ?`, [
      status,
      String(motivo || ''),
      Number(id),
    ]);
    res.json({ ok: true, status_criativo: status });
  })
);

// ======================== MÓDULO SISTEMA (PUSH, AUTH, MAIL) ========================

app.get(
  '/api/sistema/usuarios',
  exigirAuth,
  asyncHandler(async (_req, res) => {
    res.json(await database.all('SELECT id, nome, email, perfil, ativo, criado_em FROM usuarios_admin ORDER BY id ASC'));
  })
);

app.post(
  '/api/sistema/usuarios',
  exigirAuth,
  asyncHandler(async (req, res) => {
    const { nome, email, senha, perfil = 'operador' } = req.body ?? {};
    if (!nome || !email || !senha) {
      res.status(400).json({ erro: 'Nome, e-mail e senha são obrigatórios.' });
      return;
    }
    try {
      const hash = bcrypt.hashSync(String(senha), 10);
      const info = await database.run(
        'INSERT INTO usuarios_admin (nome, email, senha_hash, perfil) VALUES (?, ?, ?, ?)',
        [String(nome).trim(), String(email).trim().toLowerCase(), hash, perfil]
      );
      res.status(201).json(
        await database.get('SELECT id, nome, email, perfil, ativo, criado_em FROM usuarios_admin WHERE id = ?', [
          info.lastInsertRowid,
        ])
      );
    } catch (err) {
      if (isUniqueError(err)) {
        res.status(409).json({ erro: 'Já existe um usuário com esse e-mail.' });
        return;
      }
      throw err;
    }
  })
);

app.get(
  '/api/sistema/logs',
  exigirAuth,
  asyncHandler(async (_req, res) => {
    res.json(await database.all('SELECT * FROM logs_sistema ORDER BY id DESC LIMIT 100'));
  })
);

app.post(
  '/api/sistema/disparar',
  exigirAuth,
  asyncHandler(async (req, res) => {
    const { canal = 'PUSH', titulo, destinatario = 'Todos os jogadores da cidade', mensagem } = req.body ?? {};
    if (!titulo || !mensagem) {
      res.status(400).json({ erro: 'Título e mensagem são obrigatórios.' });
      return;
    }
    const info = await database.run(
      'INSERT INTO logs_sistema (canal, titulo, destinatario, mensagem) VALUES (?, ?, ?, ?)',
      [String(canal).toUpperCase(), String(titulo).trim(), String(destinatario).trim(), String(mensagem).trim()]
    );
    res.status(201).json(await database.get('SELECT * FROM logs_sistema WHERE id = ?', [info.lastInsertRowid]));
  })
);

// ======================== UTILITÁRIOS ========================

function safeJsonArray(raw: string): any[] {
  try {
    const parsed = JSON.parse(raw || '[]');
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function parseLocalDate(iso: string): Date {
  const [y, m, d] = iso.slice(0, 10).split('-').map(Number);
  return new Date(y, (m || 1) - 1, d || 1);
}

function addDays(date: Date, days: number): Date {
  const d = new Date(date.getTime());
  d.setDate(d.getDate() + days);
  return d;
}

function formatDate(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function haversineMetros(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const R = 6371000;
  const toRad = (g: number) => (g * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

initAppDatabase()
  .then(() => {
    app.listen(PORT, '0.0.0.0', () => {
      console.log(`ARTDOOR Backend (KEN) rodando na porta ${PORT} [${isPostgres ? 'Supabase PostgreSQL+PostGIS' : 'SQLite local'}]`);
    });
  })
  .catch((err) => {
    console.error('Falha ao inicializar banco de dados:', err);
    process.exit(1);
  });
