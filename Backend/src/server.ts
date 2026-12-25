import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import multer from 'multer';
import bcrypt from 'bcryptjs';
import fs from 'node:fs';
import path from 'node:path';
import { db, initDatabase } from './db.js';
import { parseGeoFile } from './parsers/geoParser.js';
import { exigirAuth, gerarToken, type AuthRequest } from './middleware/auth.js';

initDatabase();

const app = express();
const PORT = Number(process.env.PORT || 3333);

const uploadsDir = path.resolve(process.cwd(), 'uploads');
if (!fs.existsSync(uploadsDir)) {
  fs.mkdirSync(uploadsDir, { recursive: true });
}

app.use(helmet({ crossOriginResourcePolicy: { policy: 'cross-origin' } }));
app.use(cors({ origin: true, credentials: true }));
app.use(express.json({ limit: '15mb' }));
app.use('/uploads', express.static(uploadsDir));

const uploadMemoria = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 25 * 1024 * 1024 },
});

const uploadDisco = multer({
  storage: multer.diskStorage({
    destination: (_req, _file, cb) => cb(null, uploadsDir),
    filename: (_req, file, cb) => {
      const safe = file.originalname.replace(/[^a-zA-Z0-9._-]/g, '_');
      cb(null, `${Date.now()}_${safe}`);
    },
  }),
  limits: { fileSize: 50 * 1024 * 1024 },
});

// ======================== SAÚDE & AUTH ========================

app.get('/api/health', (_req, res) => {
  res.json({ status: 'ok', servico: 'ARTDOOR API (KEN)', versao: '1.0.0' });
});

app.post('/api/auth/login', (req, res) => {
  const { email, senha } = req.body ?? {};
  if (!email || !senha) {
    res.status(400).json({ erro: 'Informe e-mail/usuário e senha.' });
    return;
  }
  const emailNorm = String(email).trim().toLowerCase();
  const user = db
    .prepare('SELECT id, nome, email, senha_hash, perfil, ativo FROM usuarios_admin WHERE lower(email) = ? OR lower(nome) = ?')
    .get(emailNorm, emailNorm) as any;

  if (!user || !user.ativo || !bcrypt.compareSync(String(senha), user.senha_hash)) {
    res.status(401).json({ erro: 'Credenciais inválidas.' });
    return;
  }

  const payload = { id: user.id, nome: user.nome, email: user.email, perfil: user.perfil };
  const token = gerarToken(payload);
  res.json({ token, usuario: payload });
});

app.get('/api/auth/me', exigirAuth, (req: AuthRequest, res) => {
  res.json({ usuario: req.user });
});

// ======================== UPLOAD DE MÍDIA ========================

app.post('/api/upload', exigirAuth, uploadDisco.single('arquivo'), (req, res) => {
  if (!req.file) {
    res.status(400).json({ erro: 'Nenhum arquivo enviado.' });
    return;
  }
  const url = `/uploads/${req.file.filename}`;
  res.json({
    url,
    nome_original: req.file.originalname,
    tamanho: req.file.size,
    mimetype: req.file.mimetype,
  });
});

// ======================== CONFIGURAÇÕES GLOBAIS ========================

app.get('/api/configuracoes', exigirAuth, (_req, res) => {
  const rows = db.prepare('SELECT chave, valor, descricao, atualizado_em FROM configuracoes_sistema ORDER BY chave').all();
  res.json(rows);
});

app.put('/api/configuracoes', exigirAuth, (req, res) => {
  const updates = req.body as Record<string, string | number | boolean>;
  if (!updates || typeof updates !== 'object') {
    res.status(400).json({ erro: 'Payload inválido.' });
    return;
  }
  const stmt = db.prepare(
    "UPDATE configuracoes_sistema SET valor = ?, atualizado_em = datetime('now') WHERE chave = ?"
  );
  for (const [chave, valor] of Object.entries(updates)) {
    stmt.run(String(valor), chave);
  }
  // Se alterou raio_padrao_metros e o cliente pediu aplicarEmTodos = true
  if (updates.raio_padrao_metros && (req.query.aplicarTodos === 'true')) {
    const raio = Number(updates.raio_padrao_metros);
    if (Number.isFinite(raio) && raio > 0) {
      db.prepare('UPDATE pontos SET raio_metros = ?').run(raio);
    }
  }
  const rows = db.prepare('SELECT chave, valor, descricao, atualizado_em FROM configuracoes_sistema ORDER BY chave').all();
  res.json(rows);
});

// ======================== CIDADES (CONURBAÇÕES) ========================

app.get('/api/cidades', exigirAuth, (_req, res) => {
  const cidades = db
    .prepare(`
      SELECT c.*,
        (SELECT COUNT(*) FROM pontos p WHERE p.cidade_id = c.id) AS total_pontos,
        (SELECT COUNT(*) FROM grupos_pontos g WHERE g.cidade_id = c.id) AS total_grupos,
        (SELECT COUNT(*) FROM mostras m WHERE m.cidade_id = c.id) AS total_mostras
      FROM cidades c
      ORDER BY c.nome ASC
    `)
    .all();
  res.json(cidades);
});

app.get('/api/cidades/:id/resumo', exigirAuth, (req, res) => {
  const cidadeId = Number(req.params.id);
  const cidade = db.prepare('SELECT * FROM cidades WHERE id = ?').get(cidadeId) as any;
  if (!cidade) {
    res.status(404).json({ erro: 'Cidade não encontrada.' });
    return;
  }
  const totalPontos = (db.prepare('SELECT COUNT(*) AS n FROM pontos WHERE cidade_id = ?').get(cidadeId) as any).n;
  const totalGrupos = (db.prepare('SELECT COUNT(*) AS n FROM grupos_pontos WHERE cidade_id = ?').get(cidadeId) as any).n;
  const categorias = db
    .prepare('SELECT categoria, COUNT(*) AS total FROM pontos WHERE cidade_id = ? GROUP BY categoria ORDER BY total DESC')
    .all(cidadeId);

  const mostras = db
    .prepare(`
      SELECT m.*,
        l1.nome AS linguagem_1_nome, l1.sigla AS linguagem_1_sigla,
        l2.nome AS linguagem_2_nome, l2.sigla AS linguagem_2_sigla
      FROM mostras m
      LEFT JOIN linguagens l1 ON l1.id = m.linguagem_1_id
      LEFT JOIN linguagens l2 ON l2.id = m.linguagem_2_id
      WHERE m.cidade_id = ?
      ORDER BY m.numero DESC, m.id DESC
    `)
    .all(cidadeId) as any[];

  const mostraAtiva = mostras.find((m) => m.status === 'ativa') || mostras[0] || null;
  let rodadaAtiva: any = null;
  if (mostraAtiva) {
    rodadaAtiva =
      db.prepare("SELECT * FROM rodadas WHERE mostra_id = ? AND status = 'ativa' LIMIT 1").get(mostraAtiva.id) ||
      db.prepare('SELECT * FROM rodadas WHERE mostra_id = ? ORDER BY numero ASC LIMIT 1').get(mostraAtiva.id) ||
      null;
  }

  const curadoresTodos = db.prepare('SELECT id, nome FROM curadores').all() as any[];
  const mapaCuradores = new Map(curadoresTodos.map((c) => [c.id, c.nome]));

  const mostrasEnriquecidas = mostras.map((m) => {
    const ids: number[] = safeJsonArray(m.curadores_json);
    return {
      ...m,
      curadores_nomes: ids.map((id) => mapaCuradores.get(id)).filter(Boolean),
    };
  });

  res.json({
    cidade: { ...cidade, total_pontos: totalPontos, total_grupos: totalGrupos },
    categorias,
    mostras: mostrasEnriquecidas,
    mostra_ativa: mostraAtiva
      ? mostrasEnriquecidas.find((m) => m.id === mostraAtiva.id)
      : null,
    rodada_ativa: rodadaAtiva,
  });
});

app.post('/api/cidades', exigirAuth, (req, res) => {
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
    const info = db
      .prepare(
        `INSERT INTO cidades
          (nome, codigo, uf, pais, continente, municipios_contiguos, extensao_territorial, populacao, inicio_operacao)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        String(nome).trim(),
        String(codigo).trim().toUpperCase(),
        String(uf).trim().toUpperCase(),
        String(pais).trim(),
        String(continente).trim(),
        String(municipios_contiguos).trim(),
        String(extensao_territorial).trim(),
        String(populacao).trim(),
        String(inicio_operacao).trim()
      );
    const created = db.prepare('SELECT * FROM cidades WHERE id = ?').get(info.lastInsertRowid);
    res.status(201).json(created);
  } catch (err: any) {
    if (String(err.message).includes('UNIQUE')) {
      res.status(409).json({ erro: 'Já existe uma cidade com esse código.' });
      return;
    }
    res.status(500).json({ erro: 'Erro ao cadastrar cidade.' });
  }
});

app.delete('/api/cidades/:id', exigirAuth, (req, res) => {
  const id = Number(req.params.id);
  db.prepare('DELETE FROM cidades WHERE id = ?').run(id);
  res.json({ ok: true });
});

// ======================== IMPORTAÇÃO E GESTÃO DE PONTOS ========================

app.get('/api/cidades/:cidadeId/importacoes', exigirAuth, (req, res) => {
  const cidadeId = Number(req.params.cidadeId);
  const rows = db
    .prepare('SELECT * FROM importacoes_pontos WHERE cidade_id = ? ORDER BY id DESC')
    .all(cidadeId);
  res.json(rows);
});

app.post('/api/cidades/:cidadeId/importacoes', exigirAuth, uploadMemoria.single('arquivo'), (req, res) => {
  const cidadeId = Number(req.params.cidadeId);
  const nome = String(req.body?.nome || req.file?.originalname || 'Importação de Pontos').trim();
  const bairroPadrao = String(req.body?.bairro || '').trim();

  if (!req.file) {
    res.status(400).json({ erro: 'Anexe um arquivo .kml ou .geojson.' });
    return;
  }

  try {
    const raw = req.file.buffer.toString('utf8');
    const { formato, pontos } = parseGeoFile(req.file.originalname, raw);

    if (pontos.length === 0) {
      res.status(400).json({ erro: 'Nenhum ponto geográfico válido encontrado no arquivo.' });
      return;
    }

    const raioPadrao = Number(
      (db.prepare("SELECT valor FROM configuracoes_sistema WHERE chave = 'raio_padrao_metros'").get() as any)?.valor || 50
    );
    const valorPadrao = Number(
      (db.prepare("SELECT valor FROM configuracoes_sistema WHERE chave = 'valor_padrao_ponto'").get() as any)?.valor || 50
    );

    const impInfo = db
      .prepare(
        'INSERT INTO importacoes_pontos (cidade_id, nome, nome_arquivo, formato, total_pontos, status) VALUES (?, ?, ?, ?, ?, ?)'
      )
      .run(cidadeId, nome, req.file.originalname, formato, pontos.length, 'Concluído');

    const importacaoId = Number(impInfo.lastInsertRowid);
    const insertPonto = db.prepare(
      `INSERT INTO pontos (cidade_id, importacao_id, descricao, categoria, bairro, latitude, longitude, raio_metros, valor_reais)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
    );

    db.exec('BEGIN');
    try {
      for (const p of pontos) {
        insertPonto.run(
          cidadeId,
          importacaoId,
          p.descricao,
          p.categoria,
          p.bairro || bairroPadrao,
          p.latitude,
          p.longitude,
          raioPadrao,
          valorPadrao
        );
      }
      db.exec('COMMIT');
    } catch (innerErr) {
      db.exec('ROLLBACK');
      throw innerErr;
    }

    const created = db.prepare('SELECT * FROM importacoes_pontos WHERE id = ?').get(importacaoId);
    res.status(201).json({ importacao: created, total_importado: pontos.length });
  } catch (err: any) {
    res.status(400).json({ erro: `Falha ao processar arquivo: ${err.message}` });
  }
});

app.get('/api/cidades/:cidadeId/pontos', exigirAuth, (req, res) => {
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
  const total = (db.prepare(`SELECT COUNT(*) AS n FROM pontos p WHERE ${whereSql}`).get(...params) as any).n;

  const lim = Math.min(Math.max(Number(limite) || 100, 1), 5000);
  const pag = Math.max(Number(pagina) || 1, 1);
  const offset = (pag - 1) * lim;

  const itens = db
    .prepare(`
      SELECT p.*, g.nome AS grupo_nome
      FROM pontos p
      LEFT JOIN grupos_pontos g ON g.id = p.grupo_id
      WHERE ${whereSql}
      ORDER BY p.id ASC
      LIMIT ? OFFSET ?
    `)
    .all(...params, lim, offset);

  const categorias = db
    .prepare('SELECT categoria, COUNT(*) AS total FROM pontos WHERE cidade_id = ? GROUP BY categoria ORDER BY total DESC')
    .all(cidadeId);

  res.json({ total, pagina: pag, limite: lim, itens, categorias });
});

app.put('/api/pontos/:id', exigirAuth, (req, res) => {
  const id = Number(req.params.id);
  const { descricao, bairro, raio_metros, valor_reais, latitude, longitude, categoria, ativo, grupo_id } = req.body ?? {};
  const atual = db.prepare('SELECT * FROM pontos WHERE id = ?').get(id) as any;
  if (!atual) {
    res.status(404).json({ erro: 'Ponto não encontrado.' });
    return;
  }
  db.prepare(`
    UPDATE pontos SET
      descricao = ?, bairro = ?, raio_metros = ?, valor_reais = ?,
      latitude = ?, longitude = ?, categoria = ?, ativo = ?, grupo_id = ?
    WHERE id = ?
  `).run(
    descricao ?? atual.descricao,
    bairro ?? atual.bairro,
    raio_metros !== undefined ? Number(raio_metros) : atual.raio_metros,
    valor_reais !== undefined ? Number(valor_reais) : atual.valor_reais,
    latitude !== undefined ? Number(latitude) : atual.latitude,
    longitude !== undefined ? Number(longitude) : atual.longitude,
    categoria ?? atual.categoria,
    ativo !== undefined ? (ativo ? 1 : 0) : atual.ativo,
    grupo_id !== undefined ? (grupo_id === null ? null : Number(grupo_id)) : atual.grupo_id,
    id
  );
  const updated = db
    .prepare('SELECT p.*, g.nome AS grupo_nome FROM pontos p LEFT JOIN grupos_pontos g ON g.id = p.grupo_id WHERE p.id = ?')
    .get(id);
  res.json(updated);
});

app.post('/api/cidades/:cidadeId/pontos/raio-global', exigirAuth, (req, res) => {
  const cidadeId = Number(req.params.cidadeId);
  const raio = Number(req.body?.raio_metros);
  if (!Number.isFinite(raio) || raio <= 0) {
    res.status(400).json({ erro: 'Informe um raio válido em metros.' });
    return;
  }
  const info = db.prepare('UPDATE pontos SET raio_metros = ? WHERE cidade_id = ?').run(raio, cidadeId);
  res.json({ atualizados: info.changes, raio_metros: raio });
});

app.delete('/api/pontos/:id', exigirAuth, (req, res) => {
  db.prepare('DELETE FROM pontos WHERE id = ?').run(Number(req.params.id));
  res.json({ ok: true });
});

// ======================== GRUPOS DE PONTOS ========================

app.get('/api/cidades/:cidadeId/grupos', exigirAuth, (req, res) => {
  const cidadeId = Number(req.params.cidadeId);
  const grupos = db
    .prepare(`
      SELECT g.*, (SELECT COUNT(*) FROM pontos p WHERE p.grupo_id = g.id) AS total_pontos
      FROM grupos_pontos g
      WHERE g.cidade_id = ?
      ORDER BY g.nome ASC
    `)
    .all(cidadeId);
  res.json(grupos);
});

app.post('/api/cidades/:cidadeId/grupos', exigirAuth, (req, res) => {
  const cidadeId = Number(req.params.cidadeId);
  const nome = String(req.body?.nome || '').trim().toUpperCase();
  const pontosIds: number[] = Array.isArray(req.body?.pontos_ids) ? req.body.pontos_ids.map(Number) : [];

  if (!nome) {
    res.status(400).json({ erro: 'Informe o nome do grupo (ex.: A.001).' });
    return;
  }
  const existente = db
    .prepare('SELECT id FROM grupos_pontos WHERE cidade_id = ? AND upper(nome) = ?')
    .get(cidadeId, nome);
  if (existente) {
    res.status(409).json({ erro: `Já existe um grupo com o nome "${nome}" nesta cidade.` });
    return;
  }

  const info = db.prepare('INSERT INTO grupos_pontos (cidade_id, nome) VALUES (?, ?)').run(cidadeId, nome);
  const grupoId = Number(info.lastInsertRowid);

  if (pontosIds.length > 0) {
    const upd = db.prepare('UPDATE pontos SET grupo_id = ? WHERE id = ? AND cidade_id = ?');
    db.exec('BEGIN');
    try {
      for (const pid of pontosIds) upd.run(grupoId, pid, cidadeId);
      db.exec('COMMIT');
    } catch (e) {
      db.exec('ROLLBACK');
      throw e;
    }
  }

  const created = db
    .prepare('SELECT g.*, (SELECT COUNT(*) FROM pontos p WHERE p.grupo_id = g.id) AS total_pontos FROM grupos_pontos g WHERE g.id = ?')
    .get(grupoId);
  res.status(201).json(created);
});

// Geração automática equilibrada de N grupos (ex.: 32 grupos para 32 artistas!)
app.post('/api/cidades/:cidadeId/grupos/auto-distribuir', exigirAuth, (req, res) => {
  const cidadeId = Number(req.params.cidadeId);
  const cidade = db.prepare('SELECT id, distribuicao_grupos_em FROM cidades WHERE id = ?').get(cidadeId) as any;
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

  let query = 'SELECT id, categoria FROM pontos WHERE cidade_id = ? AND ativo = 1';
  if (excluirTesteAlfa) {
    query += " AND lower(categoria) NOT LIKE '%teste alfa%'";
  }
  query += ' ORDER BY categoria ASC, id ASC';
  const pontos = db.prepare(query).all(cidadeId) as Array<{ id: number; categoria: string }>;

  if (pontos.length < quantidadeGrupos) {
    res.status(400).json({ erro: 'Quantidade de pontos insuficiente para o número de grupos solicitado.' });
    return;
  }

  db.exec('BEGIN');
  try {
    db.prepare('UPDATE pontos SET grupo_id = NULL WHERE cidade_id = ?').run(cidadeId);
    db.prepare('DELETE FROM grupos_pontos WHERE cidade_id = ?').run(cidadeId);

    const insGrupo = db.prepare('INSERT INTO grupos_pontos (cidade_id, nome) VALUES (?, ?)');
    const grupoIds: number[] = [];
    for (let i = 1; i <= quantidadeGrupos; i++) {
      const nomeGrupo = `${prefixo}.${String(i).padStart(3, '0')}`;
      const info = insGrupo.run(cidadeId, nomeGrupo);
      grupoIds.push(Number(info.lastInsertRowid));
    }

    // Distribuição round-robin por categoria (cada grupo recebe proporção equilibrada de Orla, Centro, Subúrbio, Cultura, etc.!)
    const updPonto = db.prepare('UPDATE pontos SET grupo_id = ? WHERE id = ?');
    pontos.forEach((p, idx) => {
      const gid = grupoIds[idx % quantidadeGrupos];
      updPonto.run(gid, p.id);
    });

    db.prepare("UPDATE cidades SET distribuicao_grupos_em = datetime('now', 'localtime') WHERE id = ?").run(cidadeId);

    db.exec('COMMIT');
  } catch (e) {
    db.exec('ROLLBACK');
    throw e;
  }

  const cidadeAtualizada = db.prepare('SELECT distribuicao_grupos_em FROM cidades WHERE id = ?').get(cidadeId) as any;
  const grupos = db
    .prepare(`
      SELECT g.*, (SELECT COUNT(*) FROM pontos p WHERE p.grupo_id = g.id) AS total_pontos
      FROM grupos_pontos g WHERE g.cidade_id = ? ORDER BY g.nome ASC
    `)
    .all(cidadeId);
  res.json({
    total_grupos: grupos.length,
    total_pontos_distribuidos: pontos.length,
    distribuicao_grupos_em: cidadeAtualizada?.distribuicao_grupos_em || '',
    grupos,
  });
});

app.delete('/api/grupos/:id', exigirAuth, (req, res) => {
  const id = Number(req.params.id);
  db.prepare('UPDATE pontos SET grupo_id = NULL WHERE grupo_id = ?').run(id);
  db.prepare('DELETE FROM grupos_pontos WHERE id = ?').run(id);
  res.json({ ok: true });
});

// ======================== LINGUAGENS E CURADORES ========================

app.get('/api/linguagens', exigirAuth, (_req, res) => {
  res.json(db.prepare('SELECT * FROM linguagens ORDER BY nome ASC').all());
});

app.post('/api/linguagens', exigirAuth, (req, res) => {
  const { nome, sigla, especificacoes = '' } = req.body ?? {};
  if (!nome || !sigla) {
    res.status(400).json({ erro: 'Nome e sigla da linguagem são obrigatórios.' });
    return;
  }
  try {
    const info = db
      .prepare('INSERT INTO linguagens (nome, sigla, especificacoes) VALUES (?, ?, ?)')
      .run(String(nome).trim(), String(sigla).trim().toUpperCase(), String(especificacoes).trim());
    res.status(201).json(db.prepare('SELECT * FROM linguagens WHERE id = ?').get(info.lastInsertRowid));
  } catch {
    res.status(409).json({ erro: 'Já existe uma linguagem com essa sigla.' });
  }
});

app.delete('/api/linguagens/:id', exigirAuth, (req, res) => {
  db.prepare('DELETE FROM linguagens WHERE id = ?').run(Number(req.params.id));
  res.json({ ok: true });
});

app.get('/api/curadores', exigirAuth, (_req, res) => {
  const rows = db.prepare('SELECT * FROM curadores ORDER BY nome ASC').all() as any[];
  res.json(rows.map((r) => ({ ...r, linguagens: safeJsonArray(r.linguagens_json) })));
});

app.post('/api/curadores', exigirAuth, (req, res) => {
  const { nome, email = '', minibio = '', linguagens = [] } = req.body ?? {};
  if (!nome) {
    res.status(400).json({ erro: 'Nome do curador é obrigatório.' });
    return;
  }
  const info = db
    .prepare('INSERT INTO curadores (nome, email, minibio, linguagens_json) VALUES (?, ?, ?, ?)')
    .run(String(nome).trim(), String(email).trim(), String(minibio).trim(), JSON.stringify(linguagens));
  const created = db.prepare('SELECT * FROM curadores WHERE id = ?').get(info.lastInsertRowid) as any;
  res.status(201).json({ ...created, linguagens: safeJsonArray(created.linguagens_json) });
});

app.delete('/api/curadores/:id', exigirAuth, (req, res) => {
  db.prepare('DELETE FROM curadores WHERE id = ?').run(Number(req.params.id));
  res.json({ ok: true });
});

// ======================== MOSTRAS (CURADORIAS) E RODADAS ========================

app.get('/api/cidades/:cidadeId/mostras', exigirAuth, (req, res) => {
  const cidadeId = Number(req.params.cidadeId);
  const rows = db
    .prepare(`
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
    `)
    .all(cidadeId) as any[];
  res.json(rows.map((r) => ({ ...r, curadores: safeJsonArray(r.curadores_json) })));
});

app.get('/api/mostras/:id', exigirAuth, (req, res) => {
  const id = Number(req.params.id);
  const mostra = db
    .prepare(`
      SELECT m.*,
        l1.nome AS linguagem_1_nome, l1.sigla AS linguagem_1_sigla,
        l2.nome AS linguagem_2_nome, l2.sigla AS linguagem_2_sigla
      FROM mostras m
      LEFT JOIN linguagens l1 ON l1.id = m.linguagem_1_id
      LEFT JOIN linguagens l2 ON l2.id = m.linguagem_2_id
      WHERE m.id = ?
    `)
    .get(id) as any;
  if (!mostra) {
    res.status(404).json({ erro: 'Mostra não encontrada.' });
    return;
  }
  const rodadas = db.prepare('SELECT * FROM rodadas WHERE mostra_id = ? ORDER BY numero ASC').all(id);
  const artistas = db
    .prepare(`
      SELECT a.*, l.nome AS linguagem_nome, l.sigla AS linguagem_sigla,
        (SELECT COUNT(*) FROM obras o WHERE o.artista_id = a.id) AS total_obras
      FROM mostra_artistas ma
      JOIN artistas a ON a.id = ma.artista_id
      LEFT JOIN linguagens l ON l.id = a.linguagem_id
      WHERE ma.mostra_id = ?
      ORDER BY a.nome_artistico ASC
    `)
    .all(id);

  const totalProgramacao = (
    db.prepare('SELECT COUNT(*) AS n FROM programacao_rodadas WHERE mostra_id = ?').get(id) as any
  ).n;

  res.json({
    ...mostra,
    curadores: safeJsonArray(mostra.curadores_json),
    rodadas,
    artistas,
    total_programacao: totalProgramacao,
  });
});

app.post('/api/cidades/:cidadeId/mostras', exigirAuth, (req, res) => {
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
  // Calcula data_fim automática (13 semanas = 91 dias - 1) caso não informada
  const inicioDate = parseLocalDate(String(data_inicio));
  const fimDate = data_fim ? parseLocalDate(String(data_fim)) : addDays(inicioDate, numRodadas * 7 - 1);

  try {
    db.exec('BEGIN');
    if (status === 'ativa') {
      db.prepare("UPDATE mostras SET status = 'encerrada' WHERE cidade_id = ? AND status = 'ativa'").run(cidadeId);
    }

    const info = db
      .prepare(`
        INSERT INTO mostras
          (cidade_id, titulo, codigo, numero, status, data_inicio, data_fim, linguagem_1_id, linguagem_2_id, observacoes_linguagem, curadores_json)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `)
      .run(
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
        JSON.stringify(curadores)
      );

    const mostraId = Number(info.lastInsertRowid);
    // Gera automaticamente as rodadas semanais (segunda a domingo)
    const insRodada = db.prepare(
      'INSERT INTO rodadas (mostra_id, numero, codigo, data_inicio, data_fim, status) VALUES (?, ?, ?, ?, ?, ?)'
    );
    const shortCode = String(codigo).trim().toUpperCase().split(' ')[0] || 'M01';
    for (let i = 0; i < numRodadas; i++) {
      const rIni = addDays(inicioDate, i * 7);
      const rFim = addDays(rIni, 6);
      const rCod = `${String(i + 1).padStart(2, '0')}-${numRodadas}/${shortCode}`;
      insRodada.run(mostraId, i + 1, rCod, formatDate(rIni), formatDate(rFim), i === 0 ? 'ativa' : 'agendada');
    }

    db.exec('COMMIT');
    const created = db.prepare('SELECT * FROM mostras WHERE id = ?').get(mostraId);
    const rodadas = db.prepare('SELECT * FROM rodadas WHERE mostra_id = ? ORDER BY numero ASC').all(mostraId);
    res.status(201).json({ ...created, rodadas });
  } catch (err: any) {
    db.exec('ROLLBACK');
    if (String(err.message).includes('UNIQUE')) {
      res.status(409).json({ erro: 'Já existe uma Mostra com esse código.' });
      return;
    }
    res.status(500).json({ erro: `Erro ao criar Mostra: ${err.message}` });
  }
});

app.put('/api/mostras/:id', exigirAuth, (req, res) => {
  const id = Number(req.params.id);
  const atual = db.prepare('SELECT * FROM mostras WHERE id = ?').get(id) as any;
  if (!atual) {
    res.status(404).json({ erro: 'Mostra não encontrada.' });
    return;
  }
  // Código e linguagens são travados quando a Mostra está ativa (regra do Slide 12)
  const { titulo, data_inicio, data_fim, curadores, observacoes_linguagem, status } = req.body ?? {};
  db.prepare(`
    UPDATE mostras SET titulo = ?, data_inicio = ?, data_fim = ?, curadores_json = ?, observacoes_linguagem = ?, status = ?
    WHERE id = ?
  `).run(
    titulo ?? atual.titulo,
    data_inicio ?? atual.data_inicio,
    data_fim ?? atual.data_fim,
    curadores ? JSON.stringify(curadores) : atual.curadores_json,
    observacoes_linguagem ?? atual.observacoes_linguagem,
    status ?? atual.status,
    id
  );
  res.json(db.prepare('SELECT * FROM mostras WHERE id = ?').get(id));
});

app.delete('/api/mostras/:id', exigirAuth, (req, res) => {
  db.prepare('DELETE FROM mostras WHERE id = ?').run(Number(req.params.id));
  res.json({ ok: true });
});

// ======================== ARTISTAS E OBRAS (B.O.A. — VALIDAÇÃO 4 + 1 BÔNUS) ========================

app.get('/api/artistas', exigirAuth, (req, res) => {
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

  const artistas = db.prepare(sql).all(...params) as any[];
  const obrasAll = db.prepare('SELECT * FROM obras ORDER BY artista_id ASC, ordem ASC').all() as any[];
  const porArtista = new Map<number, any[]>();
  for (const o of obrasAll) {
    if (!porArtista.has(o.artista_id)) porArtista.set(o.artista_id, []);
    porArtista.get(o.artista_id)!.push(o);
  }

  res.json(
    artistas.map((a) => ({
      ...a,
      obras: porArtista.get(a.id) || [],
    }))
  );
});

app.post('/api/artistas', exigirAuth, (req, res) => {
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

  // Validação rigorosa do Slide 15: exatamente 5 obras e exatamente 1 Obra Bônus!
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

  db.exec('BEGIN');
  try {
    const info = db
      .prepare(`
        INSERT INTO artistas
          (nome_completo, nome_artistico, dominio_publico, ativo, cidade_origem, data_nascimento, data_falecimento, linguagem_id, minibio, foto_url)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `)
      .run(
        String(nome_completo).trim(),
        String(nome_artistico).trim(),
        dominio_publico ? 1 : 0,
        ativo ? 1 : 0,
        String(cidade_origem).trim(),
        String(data_nascimento).trim(),
        String(data_falecimento).trim(),
        Number(linguagem_id),
        String(minibio).trim(),
        String(foto_url).trim()
      );

    const artistaId = Number(info.lastInsertRowid);
    if (mostra_id) {
      db.prepare('INSERT OR IGNORE INTO mostra_artistas (mostra_id, artista_id) VALUES (?, ?)').run(Number(mostra_id), artistaId);
    }

    const insObra = db.prepare(`
      INSERT INTO obras (artista_id, titulo, subtitulo, descricao, dominio_publico, tipo_midia, eh_bonus, arquivo_url, ordem)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    obras.forEach((o: any, idx: number) => {
      insObra.run(
        artistaId,
        String(o.titulo).trim(),
        String(o.subtitulo || '').trim(),
        String(o.descricao || '').trim(),
        o.dominio_publico !== undefined ? (o.dominio_publico ? 1 : 0) : dominio_publico ? 1 : 0,
        String(o.tipo_midia || 'imagem'),
        o.eh_bonus ? 1 : 0,
        String(o.arquivo_url || '').trim(),
        idx + 1
      );
    });

    db.exec('COMMIT');
    const created = db.prepare('SELECT * FROM artistas WHERE id = ?').get(artistaId) as any;
    const obrasCriadas = db.prepare('SELECT * FROM obras WHERE artista_id = ? ORDER BY ordem ASC').all(artistaId);
    res.status(201).json({ ...created, obras: obrasCriadas });
  } catch (err: any) {
    db.exec('ROLLBACK');
    res.status(500).json({ erro: `Erro ao salvar artista: ${err.message}` });
  }
});

app.post('/api/mostras/:mostraId/artistas/:artistaId', exigirAuth, (req, res) => {
  db.prepare('INSERT OR IGNORE INTO mostra_artistas (mostra_id, artista_id) VALUES (?, ?)').run(
    Number(req.params.mostraId),
    Number(req.params.artistaId)
  );
  res.json({ ok: true });
});

app.delete('/api/artistas/:id', exigirAuth, (req, res) => {
  db.prepare('DELETE FROM artistas WHERE id = ?').run(Number(req.params.id));
  res.json({ ok: true });
});

// ======================== PROGRAMAÇÃO (RODADA × GRUPO × ARTISTA) ========================

app.get('/api/mostras/:mostraId/programacao', exigirAuth, (req, res) => {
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

  res.json(db.prepare(sql).all(...params));
});

app.post('/api/mostras/:mostraId/programacao/auto-gerar', exigirAuth, (req, res) => {
  const mostraId = Number(req.params.mostraId);
  const mostra = db.prepare('SELECT * FROM mostras WHERE id = ?').get(mostraId) as any;
  if (!mostra) {
    res.status(404).json({ erro: 'Mostra não encontrada.' });
    return;
  }

  // Trava de segurança: impede gerar novo rodízio automático enquanto houver Mostra ativa com programação em andamento
  const jaTemProgramacao = (
    db.prepare('SELECT COUNT(*) AS n FROM programacao_rodadas WHERE mostra_id = ?').get(mostraId) as any
  ).n;
  if (mostra.status === 'ativa' && jaTemProgramacao > 0) {
    res.status(409).json({
      erro: 'Rodízio travado: esta Mostra já está ativa com programação em andamento. Use o ajuste manual se precisar alterar um vínculo específico.',
    });
    return;
  }

  const rodadas = db.prepare('SELECT id, numero FROM rodadas WHERE mostra_id = ? ORDER BY numero ASC').all(mostraId) as any[];
  const grupos = db.prepare('SELECT id, nome FROM grupos_pontos WHERE cidade_id = ? ORDER BY nome ASC').all(mostra.cidade_id) as any[];
  let artistas = db
    .prepare('SELECT a.id FROM mostra_artistas ma JOIN artistas a ON a.id = ma.artista_id WHERE ma.mostra_id = ? AND a.ativo = 1 ORDER BY a.id ASC')
    .all(mostraId) as any[];

  if (artistas.length === 0) {
    artistas = db.prepare('SELECT id FROM artistas WHERE ativo = 1 ORDER BY id ASC').all() as any[];
  }

  if (rodadas.length === 0 || grupos.length === 0 || artistas.length === 0) {
    res.status(400).json({ erro: 'É necessário ter rodadas, grupos de pontos e artistas cadastrados para gerar o rodízio.' });
    return;
  }

  const paresPorRodada = Math.min(grupos.length, artistas.length);
  db.exec('BEGIN');
  try {
    db.prepare('DELETE FROM programacao_rodadas WHERE mostra_id = ?').run(mostraId);
    const ins = db.prepare(
      'INSERT INTO programacao_rodadas (mostra_id, rodada_id, grupo_id, artista_id) VALUES (?, ?, ?, ?)'
    );
    // Rotação cíclica: em cada rodada r, o artista i é alocado ao grupo (i + r) % grupos.length (zero repetição!)
    rodadas.forEach((rodada, rIdx) => {
      for (let i = 0; i < paresPorRodada; i++) {
        const grupo = grupos[(i + rIdx) % grupos.length];
        const artista = artistas[i];
        ins.run(mostraId, rodada.id, grupo.id, artista.id);
      }
    });
    db.exec('COMMIT');
  } catch (err: any) {
    db.exec('ROLLBACK');
    res.status(500).json({ erro: `Erro ao gerar rodízio: ${err.message}` });
    return;
  }

  res.json({
    ok: true,
    rodadas: rodadas.length,
    alocacoes_por_rodada: paresPorRodada,
    total_alocacoes: rodadas.length * paresPorRodada,
  });
});

app.post('/api/mostras/:mostraId/programacao', exigirAuth, (req, res) => {
  const mostraId = Number(req.params.mostraId);
  const { rodada_id, grupo_id, artista_id } = req.body ?? {};
  if (!rodada_id || !grupo_id || !artista_id) {
    res.status(400).json({ erro: 'Selecione rodada, grupo de pontos e artista.' });
    return;
  }
  try {
    // Substitui eventual alocação anterior do mesmo grupo ou artista nessa rodada
    db.prepare('DELETE FROM programacao_rodadas WHERE rodada_id = ? AND (grupo_id = ? OR artista_id = ?)').run(
      Number(rodada_id),
      Number(grupo_id),
      Number(artista_id)
    );
    const info = db
      .prepare('INSERT INTO programacao_rodadas (mostra_id, rodada_id, grupo_id, artista_id) VALUES (?, ?, ?, ?)')
      .run(mostraId, Number(rodada_id), Number(grupo_id), Number(artista_id));
    res.status(201).json({ id: info.lastInsertRowid });
  } catch (err: any) {
    res.status(400).json({ erro: err.message });
  }
});

// ======================== PARCEIROS, PRÊMIOS E ANÚNCIOS RESERVA ========================

app.get('/api/tipos-parceiro', exigirAuth, (_req, res) => {
  res.json(db.prepare('SELECT * FROM tipos_parceiro ORDER BY nome ASC').all());
});

app.post('/api/tipos-parceiro', exigirAuth, (req, res) => {
  const nome = String(req.body?.nome || '').trim();
  if (!nome) {
    res.status(400).json({ erro: 'Informe o tipo de parceiro.' });
    return;
  }
  try {
    const info = db.prepare('INSERT INTO tipos_parceiro (nome) VALUES (?)').run(nome);
    res.status(201).json(db.prepare('SELECT * FROM tipos_parceiro WHERE id = ?').get(info.lastInsertRowid));
  } catch {
    res.status(409).json({ erro: 'Esse tipo de parceiro já existe.' });
  }
});

app.get('/api/cidades/:cidadeId/parceiros', exigirAuth, (req, res) => {
  const cidadeId = Number(req.params.cidadeId);
  const rows = db
    .prepare(`
      SELECT pa.*, tp.nome AS tipo_nome
      FROM parceiros pa
      LEFT JOIN tipos_parceiro tp ON tp.id = pa.tipo_parceiro_id
      WHERE pa.cidade_id = ?
      ORDER BY pa.nome ASC
    `)
    .all(cidadeId);
  res.json(rows);
});

app.post('/api/cidades/:cidadeId/parceiros', exigirAuth, (req, res) => {
  const cidadeId = Number(req.params.cidadeId);
  const { nome, tipo_parceiro_id, email = '', telefone = '', data_assinatura = '', data_renovacao = '' } = req.body ?? {};
  if (!nome) {
    res.status(400).json({ erro: 'Nome do parceiro é obrigatório.' });
    return;
  }
  const info = db
    .prepare(`
      INSERT INTO parceiros (cidade_id, nome, tipo_parceiro_id, email, telefone, data_assinatura, data_renovacao)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `)
    .run(cidadeId, String(nome).trim(), tipo_parceiro_id ? Number(tipo_parceiro_id) : null, email, telefone, data_assinatura, data_renovacao);
  res.status(201).json(db.prepare('SELECT * FROM parceiros WHERE id = ?').get(info.lastInsertRowid));
});

app.delete('/api/parceiros/:id', exigirAuth, (req, res) => {
  db.prepare('DELETE FROM parceiros WHERE id = ?').run(Number(req.params.id));
  res.json({ ok: true });
});

app.get('/api/mostras/:mostraId/premios', exigirAuth, (req, res) => {
  const mostraId = Number(req.params.mostraId);
  const rows = db
    .prepare(`
      SELECT pr.*, pa.nome AS parceiro_nome, r.codigo AS rodada_codigo, r.numero AS rodada_numero
      FROM premios pr
      LEFT JOIN parceiros pa ON pa.id = pr.parceiro_id
      LEFT JOIN rodadas r ON r.id = pr.rodada_id
      WHERE pr.mostra_id = ?
      ORDER BY COALESCE(r.numero, 999) ASC, pr.id DESC
    `)
    .all(mostraId) as any[];
  res.json(rows.map((r) => ({ ...r, pontos_alocados: safeJsonArray(r.pontos_alocados_json) })));
});

app.post('/api/mostras/:mostraId/premios', exigirAuth, (req, res) => {
  const mostraId = Number(req.params.mostraId);
  const {
    rodada_id = null,
    parceiro_id = null,
    nome,
    descricao = '',
    percentual_troca = 70,
    anuncio_url = '',
    pontos_alocados = [],
  } = req.body ?? {};

  if (!nome) {
    res.status(400).json({ erro: 'Nome do prêmio é obrigatório.' });
    return;
  }

  db.exec('BEGIN');
  try {
    const info = db
      .prepare(`
        INSERT INTO premios (mostra_id, rodada_id, parceiro_id, nome, descricao, percentual_troca, anuncio_url, pontos_alocados_json)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?)
      `)
      .run(
        mostraId,
        rodada_id ? Number(rodada_id) : null,
        parceiro_id ? Number(parceiro_id) : null,
        String(nome).trim(),
        String(descricao).trim(),
        Number(percentual_troca),
        String(anuncio_url).trim(),
        JSON.stringify(pontos_alocados)
      );

    // Bloqueio unificado automático dos pontos alocados ao parceiro nessa rodada
    if (rodada_id && Array.isArray(pontos_alocados) && pontos_alocados.length > 0) {
      const insReserva = db.prepare(`
        INSERT OR REPLACE INTO reservas_pontos (ponto_id, rodada_id, origem, entidade_id, status, anuncio_url)
        VALUES (?, ?, 'parceiro', ?, 'confirmado', ?)
      `);
      for (const pid of pontos_alocados) {
        insReserva.run(Number(pid), Number(rodada_id), Number(parceiro_id || 0), String(anuncio_url || ''));
      }
    }
    db.exec('COMMIT');
    res.status(201).json(db.prepare('SELECT * FROM premios WHERE id = ?').get(info.lastInsertRowid));
  } catch (err: any) {
    db.exec('ROLLBACK');
    res.status(500).json({ erro: err.message });
  }
});

app.delete('/api/premios/:id', exigirAuth, (req, res) => {
  db.prepare('DELETE FROM premios WHERE id = ?').run(Number(req.params.id));
  res.json({ ok: true });
});

// Anúncios Reserva (Fallback para pontos sem anunciante)
app.get('/api/anuncios-reserva', exigirAuth, (_req, res) => {
  res.json(db.prepare('SELECT * FROM anuncios_reserva ORDER BY id DESC').all());
});

app.post('/api/anuncios-reserva', exigirAuth, (req, res) => {
  const { cidade_id = null, titulo, tipo = 'institucional_artdoor', arquivo_url = '', cta_url = 'https://www.artdoor.com.br', ativo = true } = req.body ?? {};
  if (!titulo) {
    res.status(400).json({ erro: 'Título do anúncio reserva é obrigatório.' });
    return;
  }
  const info = db
    .prepare('INSERT INTO anuncios_reserva (cidade_id, titulo, tipo, arquivo_url, cta_url, ativo) VALUES (?, ?, ?, ?, ?, ?)')
    .run(cidade_id ? Number(cidade_id) : null, String(titulo).trim(), tipo, arquivo_url, cta_url, ativo ? 1 : 0);
  res.status(201).json(db.prepare('SELECT * FROM anuncios_reserva WHERE id = ?').get(info.lastInsertRowid));
});

app.delete('/api/anuncios-reserva/:id', exigirAuth, (req, res) => {
  db.prepare('DELETE FROM anuncios_reserva WHERE id = ?').run(Number(req.params.id));
  res.json({ ok: true });
});

// ======================== PONTUAÇÃO FLEXÍVEL & EXTRATO AUDITÁVEL (LEDGER) ========================

app.get('/api/regras-pontuacao', exigirAuth, (_req, res) => {
  res.json(db.prepare('SELECT * FROM regras_pontuacao ORDER BY tipo ASC, id ASC').all());
});

app.post('/api/regras-pontuacao', exigirAuth, (req, res) => {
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
    const info = db
      .prepare(`
        INSERT INTO regras_pontuacao (codigo, nome, descricao, pontos, multiplicador_primeiro_clique, limite_por_obra, tipo, vigencia_futura)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?)
      `)
      .run(
        cod,
        String(nome).trim(),
        String(descricao).trim(),
        Number(pontos),
        Number(multiplicador_primeiro_clique),
        limite_por_obra !== null && limite_por_obra !== '' ? Number(limite_por_obra) : null,
        tipo,
        vigencia_futura
      );
    res.status(201).json(db.prepare('SELECT * FROM regras_pontuacao WHERE id = ?').get(info.lastInsertRowid));
  } catch {
    res.status(409).json({ erro: 'Já existe uma regra com esse código.' });
  }
});

app.put('/api/regras-pontuacao/:id', exigirAuth, (req, res) => {
  const id = Number(req.params.id);
  const atual = db.prepare('SELECT * FROM regras_pontuacao WHERE id = ?').get(id) as any;
  if (!atual) {
    res.status(404).json({ erro: 'Regra não encontrada.' });
    return;
  }
  const { nome, descricao, pontos, multiplicador_primeiro_clique, limite_por_obra, ativo, vigencia_futura } = req.body ?? {};
  db.prepare(`
    UPDATE regras_pontuacao SET
      nome = ?, descricao = ?, pontos = ?, multiplicador_primeiro_clique = ?,
      limite_por_obra = ?, ativo = ?, vigencia_futura = ?, atualizado_em = datetime('now')
    WHERE id = ?
  `).run(
    nome ?? atual.nome,
    descricao ?? atual.descricao,
    pontos !== undefined ? Number(pontos) : atual.pontos,
    multiplicador_primeiro_clique !== undefined ? Number(multiplicador_primeiro_clique) : atual.multiplicador_primeiro_clique,
    limite_por_obra !== undefined ? (limite_por_obra === null || limite_por_obra === '' ? null : Number(limite_por_obra)) : atual.limite_por_obra,
    ativo !== undefined ? (ativo ? 1 : 0) : atual.ativo,
    vigencia_futura ?? atual.vigencia_futura,
    id
  );
  res.json(db.prepare('SELECT * FROM regras_pontuacao WHERE id = ?').get(id));
});

app.get('/api/auditoria/extrato', exigirAuth, (req, res) => {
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
  const itens = db
    .prepare(`SELECT * FROM extrato_pontuacao WHERE ${where.join(' AND ')} ORDER BY id DESC LIMIT 200`)
    .all(...params);
  res.json(itens);
});

// ======================== MÓDULO SISTEMA (PUSH, AUTH, MAIL) ========================

app.get('/api/sistema/usuarios', exigirAuth, (_req, res) => {
  res.json(db.prepare('SELECT id, nome, email, perfil, ativo, criado_em FROM usuarios_admin ORDER BY id ASC').all());
});

app.post('/api/sistema/usuarios', exigirAuth, (req, res) => {
  const { nome, email, senha, perfil = 'operador' } = req.body ?? {};
  if (!nome || !email || !senha) {
    res.status(400).json({ erro: 'Nome, e-mail e senha são obrigatórios.' });
    return;
  }
  try {
    const hash = bcrypt.hashSync(String(senha), 10);
    const info = db
      .prepare('INSERT INTO usuarios_admin (nome, email, senha_hash, perfil) VALUES (?, ?, ?, ?)')
      .run(String(nome).trim(), String(email).trim().toLowerCase(), hash, perfil);
    res.status(201).json(
      db.prepare('SELECT id, nome, email, perfil, ativo, criado_em FROM usuarios_admin WHERE id = ?').get(info.lastInsertRowid)
    );
  } catch {
    res.status(409).json({ erro: 'Já existe um usuário com esse e-mail.' });
  }
});

app.get('/api/sistema/logs', exigirAuth, (_req, res) => {
  res.json(db.prepare('SELECT * FROM logs_sistema ORDER BY id DESC LIMIT 100').all());
});

app.post('/api/sistema/disparar', exigirAuth, (req, res) => {
  const { canal = 'PUSH', titulo, destinatario = 'Todos os jogadores da cidade', mensagem } = req.body ?? {};
  if (!titulo || !mensagem) {
    res.status(400).json({ erro: 'Título e mensagem são obrigatórios.' });
    return;
  }
  const info = db
    .prepare('INSERT INTO logs_sistema (canal, titulo, destinatario, mensagem) VALUES (?, ?, ?, ?)')
    .run(String(canal).toUpperCase(), String(titulo).trim(), String(destinatario).trim(), String(mensagem).trim());
  res.status(201).json(db.prepare('SELECT * FROM logs_sistema WHERE id = ?').get(info.lastInsertRowid));
});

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

app.listen(PORT, () => {
  console.log(`ARTDOOR Backend (KEN) rodando em http://localhost:${PORT}`);
});
