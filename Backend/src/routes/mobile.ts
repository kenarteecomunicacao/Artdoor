import { Router } from 'express';
import bcrypt from 'bcryptjs';
import crypto from 'node:crypto';
import jwt from 'jsonwebtoken';
import multer from 'multer';
import { database, isPostgres, withTransaction } from '../database.js';
import { JWT_SECRET } from '../middleware/auth.js';
import { obterOuPreencherBairroPonto } from '../utils/bairro.js';
import { salvarMidiaPermanente } from '../utils/storage.js';
import { buscarFormularioElegivelNoPonto, type PerguntaFormulario } from './formularios.js';

export const mobileRouter = Router();

const uploadFotoPremio = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 8 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    const ok = /^image\/(png|jpeg|jpg|webp)$/i.test(file.mimetype || '');
    if (!ok) {
      cb(new Error('Envie uma imagem válida (JPG, PNG ou WEBP).'));
      return;
    }
    cb(null, true);
  },
});

function gerarHashtagCidade(cidadeNome: string): string {
  const slug = String(cidadeNome || 'salvador')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-zA-Z0-9]+/g, '')
    .toLowerCase();
  return `#artdoor${slug || 'salvador'}`;
}

const boolVal = (v: unknown) => (isPostgres ? Boolean(v) : v ? 1 : 0);

interface JogadorPayload {
  id: number;
  nome: string;
  email: string;
  tipo: 'jogador';
}

function exigirJogador(req: any, res: any, next: any) {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) {
    res.status(401).json({ erro: 'Faça login no App Artdoor para continuar.' });
    return;
  }
  try {
    const decoded = jwt.verify(header.slice(7), JWT_SECRET) as JogadorPayload;
    if (decoded.tipo !== 'jogador') {
      res.status(403).json({ erro: 'Token inválido para o aplicativo mobile.' });
      return;
    }
    req.jogador = decoded;
    next();
  } catch {
    res.status(401).json({ erro: 'Sessão expirada. Entre novamente.' });
  }
}

const wrap =
  (fn: (req: any, res: any) => Promise<any>) => (req: any, res: any) =>
    Promise.resolve(fn(req, res)).catch((err) => {
      console.error('Erro rota mobile:', err);
      res.status(500).json({ erro: err?.message || 'Erro interno no servidor.' });
    });

async function getConfigNum(chave: string, padrao: number): Promise<number> {
  const row = await database.get('SELECT valor FROM configuracoes_sistema WHERE chave = ?', [chave]);
  const n = Number(row?.valor);
  return Number.isFinite(n) ? n : padrao;
}

async function getMostraERodadaAtiva(cidadeId: number) {
  const mostra =
    (await database.get("SELECT * FROM mostras WHERE cidade_id = ? AND status = 'ativa' ORDER BY id DESC LIMIT 1", [cidadeId])) ||
    (await database.get('SELECT * FROM mostras WHERE cidade_id = ? ORDER BY id DESC LIMIT 1', [cidadeId]));
  if (!mostra) return { mostra: null, rodada: null };
  const rodada =
    (await database.get("SELECT * FROM rodadas WHERE mostra_id = ? AND status = 'ativa' ORDER BY numero ASC LIMIT 1", [mostra.id])) ||
    (await database.get('SELECT * FROM rodadas WHERE mostra_id = ? ORDER BY numero ASC LIMIT 1', [mostra.id]));
  return { mostra, rodada };
}

async function getPontuacaoJogador(email: string, mostraId: number): Promise<number> {
  const row = await database.get(
    "SELECT COALESCE(SUM(pontos_delta), 0) AS total FROM extrato_pontuacao WHERE lower(usuario_email) = ? AND mostra_id = ? AND status = 'VALIDO'",
    [email.toLowerCase(), mostraId]
  );
  return Math.max(0, Number(row?.total || 0));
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

// ======================== AUTH JOGADOR ========================

mobileRouter.post(
  '/cadastro',
  wrap(async (req, res) => {
    const { nome, email, senha, faixa_etaria = '', genero = '', bairro = '' } = req.body ?? {};
    if (!nome || !email || !senha) {
      res.status(400).json({ erro: 'Nome, e-mail e senha são obrigatórios.' });
      return;
    }
    const emailNorm = String(email).trim().toLowerCase();
    const existente = await database.get('SELECT id FROM jogadores WHERE lower(email) = ?', [emailNorm]);
    if (existente) {
      res.status(409).json({ erro: 'Já existe uma conta cadastrada com este e-mail.' });
      return;
    }
    const cidade = await database.get('SELECT id FROM cidades ORDER BY id ASC LIMIT 1');
    const hash = bcrypt.hashSync(String(senha), 10);
    const info = await database.run(
      `INSERT INTO jogadores (nome, email, senha_hash, cidade_id, faixa_etaria, genero, bairro)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [String(nome).trim(), emailNorm, hash, cidade?.id ?? null, faixa_etaria, genero, bairro]
    );
    const payload: JogadorPayload = { id: info.lastInsertRowid, nome: String(nome).trim(), email: emailNorm, tipo: 'jogador' };
    const token = jwt.sign(payload, JWT_SECRET, { expiresIn: '30d' });
    res.status(201).json({ token, jogador: { ...payload, cidade_id: cidade?.id ?? 1, apenas_colecionador: false } });
  })
);

mobileRouter.post(
  '/login',
  wrap(async (req, res) => {
    const { email, senha } = req.body ?? {};
    if (!email || !senha) {
      res.status(400).json({ erro: 'Informe e-mail e senha.' });
      return;
    }
    const emailNorm = String(email).trim().toLowerCase();
    const jog = await database.get('SELECT * FROM jogadores WHERE lower(email) = ?', [emailNorm]);
    if (!jog || !jog.ativo || !bcrypt.compareSync(String(senha), jog.senha_hash)) {
      res.status(401).json({ erro: 'E-mail ou senha incorretos.' });
      return;
    }
    const payload: JogadorPayload = { id: Number(jog.id), nome: jog.nome, email: jog.email, tipo: 'jogador' };
    const token = jwt.sign(payload, JWT_SECRET, { expiresIn: '30d' });
    res.json({
      token,
      jogador: {
        id: Number(jog.id),
        nome: jog.nome,
        email: jog.email,
        cidade_id: Number(jog.cidade_id || 1),
        faixa_etaria: jog.faixa_etaria || '',
        genero: jog.genero || '',
        bairro: jog.bairro || '',
        apenas_colecionador: Boolean(jog.apenas_colecionador),
      },
    });
  })
);

const DEFAULT_NOTIF_PREFS = {
  notificacoes_ativas: true,
  sons_ativos: true,
  obras_proximas: true,
  cliques_compartilhados: true,
  autores_completos: false,
  rodadas_premios: true,
  quizzes_pesquisas: true,
};

const PUBLIC_SITE_URL = (process.env.PUBLIC_SITE_URL || 'https://artdoor-site.onrender.com').replace(/\/+$/, '');

function parseNotifPrefs(raw?: string) {
  try {
    return { ...DEFAULT_NOTIF_PREFS, ...(JSON.parse(raw || '{}') || {}) };
  } catch {
    return { ...DEFAULT_NOTIF_PREFS };
  }
}

mobileRouter.get(
  '/perfil',
  exigirJogador,
  wrap(async (req, res) => {
    const jog = await database.get('SELECT * FROM jogadores WHERE id = ?', [req.jogador.id]);
    if (!jog) {
      res.status(404).json({ erro: 'Jogador não encontrado.' });
      return;
    }
    const totalColetas = Number((await database.get('SELECT COUNT(*) AS n FROM coletas WHERE jogador_id = ?', [jog.id]))?.n || 0);
    const totalLinks = Number((await database.get('SELECT COUNT(*) AS n FROM links_rastreaveis WHERE jogador_id = ?', [jog.id]))?.n || 0);
    res.json({
      id: Number(jog.id),
      nome: jog.nome,
      email: jog.email,
      cidade_id: Number(jog.cidade_id || 1),
      faixa_etaria: jog.faixa_etaria || '',
      genero: jog.genero || '',
      bairro: jog.bairro || '',
      interesses: safeJson(jog.interesses_json),
      apenas_colecionador: Boolean(jog.apenas_colecionador),
      notif_prefs: parseNotifPrefs(jog.notif_prefs_json),
      estatisticas: { total_coletas: totalColetas, total_compartilhamentos: totalLinks },
    });
  })
);

mobileRouter.put(
  '/perfil',
  exigirJogador,
  wrap(async (req, res) => {
    const { faixa_etaria, genero, bairro, interesses, apenas_colecionador, notif_prefs } = req.body ?? {};
    const atual = await database.get('SELECT * FROM jogadores WHERE id = ?', [req.jogador.id]);
    if (!atual) {
      res.status(404).json({ erro: 'Jogador não encontrado.' });
      return;
    }
    const mergedNotif = notif_prefs
      ? JSON.stringify({ ...parseNotifPrefs(atual.notif_prefs_json), ...notif_prefs })
      : atual.notif_prefs_json || JSON.stringify(DEFAULT_NOTIF_PREFS);

    await database.run(
      `UPDATE jogadores SET faixa_etaria = ?, genero = ?, bairro = ?, interesses_json = ?, apenas_colecionador = ?, notif_prefs_json = ? WHERE id = ?`,
      [
        faixa_etaria ?? atual.faixa_etaria,
        genero ?? atual.genero,
        bairro ?? atual.bairro,
        interesses ? JSON.stringify(interesses) : atual.interesses_json,
        apenas_colecionador !== undefined ? boolVal(apenas_colecionador) : boolVal(atual.apenas_colecionador),
        mergedNotif,
        req.jogador.id,
      ]
    );
    res.json({ ok: true, notif_prefs: parseNotifPrefs(mergedNotif) });
  })
);

// ======================== RADAR (POSTGIS EM TEMPO REAL) ========================

mobileRouter.get(
  '/radar',
  exigirJogador,
  wrap(async (req, res) => {
    const lat = Number(req.query.lat ?? -13.0103); // Farol da Barra padrão se não informado
    const lng = Number(req.query.lng ?? -38.5329);
    const limite = Math.min(Math.max(Number(req.query.limite || 20), 1), 50);

    const jog = await database.get('SELECT * FROM jogadores WHERE id = ?', [req.jogador.id]);
    const cidadeId = Number(jog?.cidade_id || 1);
    const { mostra, rodada } = await getMostraERodadaAtiva(cidadeId);
    const cooldownHoras = await getConfigNum('cooldown_horas', 3);

    // Busca os pontos mais próximos usando PostGIS (ou Haversine fallback)
    let proximos: any[] = [];
    if (isPostgres) {
      proximos = await database.all(
        `SELECT p.id, p.descricao, p.categoria, p.bairro, p.latitude, p.longitude, p.raio_metros, p.grupo_id, g.nome AS grupo_nome,
                ST_Distance(p.geom, ST_SetSRID(ST_MakePoint(?, ?), 4326)::geography) AS distancia_metros
         FROM pontos p
         LEFT JOIN grupos_pontos g ON g.id = p.grupo_id
         WHERE p.cidade_id = ? AND p.ativo = TRUE
         ORDER BY p.geom <-> ST_SetSRID(ST_MakePoint(?, ?), 4326)::geography
         LIMIT ?`,
        [lng, lat, cidadeId, lng, lat, limite]
      );
    } else {
      const todos = await database.all(
        `SELECT p.id, p.descricao, p.categoria, p.bairro, p.latitude, p.longitude, p.raio_metros, p.grupo_id, g.nome AS grupo_nome
         FROM pontos p LEFT JOIN grupos_pontos g ON g.id = p.grupo_id
         WHERE p.cidade_id = ? AND p.ativo = 1`,
        [cidadeId]
      );
      proximos = todos
        .map((p) => ({
          ...p,
          distancia_metros: haversineMetros(lat, lng, Number(p.latitude), Number(p.longitude)),
        }))
        .sort((a, b) => a.distancia_metros - b.distancia_metros)
        .slice(0, limite);
    }

    // Mapeia artista alocado a cada grupo nesta rodada (ou atribui fallback determinístico se ainda não rodou programação)
    const progMap = new Map<number, any>();
    if (rodada) {
      const prog = await database.all(
        `SELECT pr.grupo_id, a.id AS artista_id, a.nome_artistico, l.nome AS linguagem_nome, l.sigla AS linguagem_sigla
         FROM programacao_rodadas pr
         JOIN artistas a ON a.id = pr.artista_id
         LEFT JOIN linguagens l ON l.id = a.linguagem_id
         WHERE pr.rodada_id = ?`,
        [rodada.id]
      );
      for (const p of prog) progMap.set(Number(p.grupo_id), p);
    }
    const artistasFallback = await database.all(
      `SELECT a.id AS artista_id, a.nome_artistico, l.nome AS linguagem_nome, l.sigla AS linguagem_sigla
       FROM artistas a LEFT JOIN linguagens l ON l.id = a.linguagem_id WHERE a.ativo = ? ORDER BY a.id ASC`,
      [boolVal(true)]
    );

    const anunciosReserva = await database.all('SELECT * FROM anuncios_reserva WHERE ativo = ? ORDER BY id ASC', [boolVal(true)]);
    const cidadeRowRadar = await database.get('SELECT nome FROM cidades WHERE id = ?', [cidadeId]);
    const cidadeNomeRadar = String(cidadeRowRadar?.nome || 'Salvador').trim();
    const formatarTituloAnuncio = (txt: string) =>
      String(txt || `Baixe o App Artdoor e aproveite a Cultura de ${cidadeNomeRadar}.`).replace(
        /\{cidade\}/gi,
        cidadeNomeRadar
      );
    const coletasJog = mostra
      ? await database.all('SELECT ponto_id, artista_id, obra_id, coletado_em FROM coletas WHERE jogador_id = ? AND mostra_id = ?', [
          req.jogador.id,
          mostra.id,
        ])
      : [];

    const agoraMs = Date.now();
    const cooldownMs = cooldownHoras * 3600 * 1000;

    const pontosEnriquecidos = proximos.map((p, idx) => {
      const pid = Number(p.id);
      const gid = p.grupo_id ? Number(p.grupo_id) : null;
      const artista =
        (gid ? progMap.get(gid) : null) ||
        (artistasFallback.length > 0 ? artistasFallback[(gid ?? pid) % artistasFallback.length] : null);

      const anuncioRaw =
        anunciosReserva.length > 0
          ? anunciosReserva[idx % anunciosReserva.length]
          : {
              titulo: `Baixe o App Artdoor e aproveite a Cultura de ${cidadeNomeRadar}.`,
              tipo: 'institucional_artdoor',
              cta_url: process.env.PUBLIC_APP_URL || 'https://artdoor-app.onrender.com',
            };
      const anuncio = { ...anuncioRaw, titulo: formatarTituloAnuncio(anuncioRaw.titulo) };

      // Cooldown do jogador neste ponto
      const coletasNestePonto = coletasJog
        .filter((c) => Number(c.ponto_id) === pid)
        .sort((a, b) => new Date(b.coletado_em).getTime() - new Date(a.coletado_em).getTime());
      const ultimaColeta = coletasNestePonto[0];
      let emCooldown = false;
      let cooldownRestanteMin = 0;
      if (ultimaColeta) {
        const diff = agoraMs - new Date(ultimaColeta.coletado_em).getTime();
        if (diff < cooldownMs) {
          emCooldown = true;
          cooldownRestanteMin = Math.ceil((cooldownMs - diff) / 60000);
        }
      }

      const coletadasDoArtista = artista
        ? coletasJog.filter((c) => Number(c.artista_id) === Number(artista.artista_id)).length
        : 0;

      const dist = Math.round(Number(p.distancia_metros));
      const raio = Number(p.raio_metros || 50);

      return {
        id: pid,
        descricao: p.descricao,
        categoria: p.categoria,
        bairro: p.bairro || '',
        latitude: Number(p.latitude),
        longitude: Number(p.longitude),
        raio_metros: raio,
        grupo_nome: p.grupo_nome || 'Teste Alfa',
        distancia_metros: dist,
        dentro_do_raio: dist <= raio,
        em_cooldown: emCooldown,
        cooldown_restante_min: cooldownRestanteMin,
        artista: artista
          ? {
              id: Number(artista.artista_id),
              nome_artistico: artista.nome_artistico,
              linguagem_nome: artista.linguagem_nome || '',
              linguagem_sigla: artista.linguagem_sigla || '',
              coletadas: Math.min(coletadasDoArtista, 5),
              total_obras: 5,
            }
          : null,
        anuncio: {
          titulo: anuncio.titulo,
          tipo: anuncio.tipo,
          cta_url: anuncio.cta_url,
        },
      };
    });

    res.json({
      mostra: mostra ? { id: Number(mostra.id), codigo: mostra.codigo, titulo: mostra.titulo } : null,
      rodada: rodada ? { id: Number(rodada.id), codigo: rodada.codigo, data_inicio: rodada.data_inicio, data_fim: rodada.data_fim } : null,
      cooldown_horas: cooldownHoras,
      notif_prefs: parseNotifPrefs(jog?.notif_prefs_json),
      pontos: pontosEnriquecidos,
    });
  })
);

// ======================== COLETA DE OBRA (COM COOLDOWN + OBRA BÔNUS AUTOMÁTICA) ========================

mobileRouter.post(
  '/coletar',
  exigirJogador,
  wrap(async (req, res) => {
    const { ponto_id, latitude, longitude, modo_teste = false } = req.body ?? {};
    if (!ponto_id) {
      res.status(400).json({ erro: 'Informe o ponto_id para coleta.' });
      return;
    }

    const jog = await database.get('SELECT * FROM jogadores WHERE id = ?', [req.jogador.id]);
    const ponto = await database.get('SELECT * FROM pontos WHERE id = ?', [Number(ponto_id)]);
    if (!jog || !ponto) {
      res.status(404).json({ erro: 'Ponto de arte não encontrado.' });
      return;
    }

    const { mostra, rodada } = await getMostraERodadaAtiva(Number(ponto.cidade_id));
    if (!mostra) {
      res.status(400).json({ erro: 'Não há Mostra ativa nesta cidade.' });
      return;
    }

    // Validação de distância (dispensável apenas no modo_teste para avaliação no computador)
    if (!modo_teste && Number.isFinite(Number(latitude)) && Number.isFinite(Number(longitude))) {
      const dist = haversineMetros(Number(latitude), Number(longitude), Number(ponto.latitude), Number(ponto.longitude));
      if (dist > Number(ponto.raio_metros || 50) + 15) {
        res.status(400).json({ erro: `Você está a ${Math.round(dist)}m do ponto. Aproxime-se até ${ponto.raio_metros}m para coletar.` });
        return;
      }
    }

    // Validação de cooldown configurável (padrão 3h no mesmo ponto)
    const cooldownHoras = await getConfigNum('cooldown_horas', 3);
    if (!modo_teste) {
      const ultima = await database.get(
        'SELECT coletado_em FROM coletas WHERE jogador_id = ? AND ponto_id = ? ORDER BY coletado_em DESC LIMIT 1',
        [jog.id, ponto.id]
      );
      if (ultima) {
        const diffMs = Date.now() - new Date(ultima.coletado_em).getTime();
        if (diffMs < cooldownHoras * 3600 * 1000) {
          const minRest = Math.ceil((cooldownHoras * 3600 * 1000 - diffMs) / 60000);
          res.status(429).json({
            erro: `Você já coletou neste ponto recentemente. Aguarde ${minRest} min (intervalo de ${cooldownHoras}h).`,
          });
          return;
        }
      }
    }

    // Descobre o artista alocado ao grupo deste ponto na rodada atual
    let artistaRow: any = null;
    if (rodada && ponto.grupo_id) {
      artistaRow = await database.get(
        `SELECT a.* FROM programacao_rodadas pr JOIN artistas a ON a.id = pr.artista_id WHERE pr.rodada_id = ? AND pr.grupo_id = ?`,
        [rodada.id, ponto.grupo_id]
      );
    }
    if (!artistaRow) {
      const todosArts = await database.all('SELECT * FROM artistas WHERE ativo = ? ORDER BY id ASC', [boolVal(true)]);
      if (todosArts.length === 0) {
        res.status(400).json({ erro: 'Nenhum artista cadastrado no B.O.A.' });
        return;
      }
      artistaRow = todosArts[(Number(ponto.grupo_id || ponto.id)) % todosArts.length];
    }

    // Busca as 4 obras regulares + 1 Obra Bônus do artista
    const obrasArtista = await database.all('SELECT * FROM obras WHERE artista_id = ? ORDER BY ordem ASC', [artistaRow.id]);
    const regulares = obrasArtista.filter((o) => !o.eh_bonus);
    const obraBonus = obrasArtista.find((o) => Boolean(o.eh_bonus));

    const jaColetadas = await database.all(
      'SELECT obra_id FROM coletas WHERE jogador_id = ? AND mostra_id = ? AND artista_id = ?',
      [jog.id, mostra.id, artistaRow.id]
    );
    const setColetadas = new Set(jaColetadas.map((c) => Number(c.obra_id)));

    const proximaObra = regulares.find((o) => !setColetadas.has(Number(o.id)));
    if (!proximaObra) {
      res.status(200).json({
        ja_completo: true,
        mensagem: `Você já completou todas as obras de ${artistaRow.nome_artistico} nesta Mostra!`,
      });
      return;
    }

    // Escolhe anúncio vigente do ponto (reserva se não houver pago/parceiro)
    const cidadeRowColeta = await database.get('SELECT nome FROM cidades WHERE id = ?', [Number(ponto.cidade_id || jog.cidade_id || 1)]);
    const nomeCidadeColeta = String(cidadeRowColeta?.nome || 'Salvador').trim();
    const reserva = await database.get('SELECT * FROM anuncios_reserva WHERE ativo = ? ORDER BY id ASC LIMIT 1', [boolVal(true)]);
    const anuncioTitulo = String(
      reserva?.titulo || `Baixe o App Artdoor e aproveite a Cultura de ${nomeCidadeColeta}.`
    ).replace(/\{cidade\}/gi, nomeCidadeColeta);
    const anuncioTipo = reserva?.tipo || 'institucional_artdoor';
    const anuncioCta = reserva?.cta_url || process.env.PUBLIC_APP_URL || 'https://artdoor-app.onrender.com';

    const regraColeta = await database.get("SELECT pontos FROM regras_pontuacao WHERE codigo = 'COLETA_OBRA'");
    const regraBonus = await database.get("SELECT pontos FROM regras_pontuacao WHERE codigo = 'COMPLETAR_ARTISTA'");
    const ptsColeta = Number(regraColeta?.pontos ?? 10);
    const ptsBonus = Number(regraBonus?.pontos ?? 15);

    const resultado = await withTransaction(async (tx) => {
      const colInfo = await tx.run(
        `INSERT INTO coletas (jogador_id, mostra_id, rodada_id, ponto_id, artista_id, obra_id, anuncio_titulo, anuncio_tipo, anuncio_cta, eh_bonus)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [jog.id, mostra.id, rodada?.id ?? null, ponto.id, artistaRow.id, proximaObra.id, anuncioTitulo, anuncioTipo, anuncioCta, boolVal(false)]
      );

      let pontosGanhos = 0;
      if (!jog.apenas_colecionador) {
        pontosGanhos += ptsColeta;
        await tx.run(
          `INSERT INTO extrato_pontuacao (mostra_id, rodada_id, usuario_nome, usuario_email, tipo_evento, referencia, pontos_delta, status, motivo)
           VALUES (?, ?, ?, ?, 'COLETA_OBRA', ?, ?, 'VALIDO', ?)`,
          [
            mostra.id,
            rodada?.id ?? null,
            jog.nome,
            jog.email,
            `"${proximaObra.titulo}" (${artistaRow.nome_artistico}) • Ponto ${ponto.descricao}`,
            ptsColeta,
            `Coleta confirmada no ponto ${ponto.descricao}`,
          ]
        );
      }

      // Se acabou de completar as 4 obras regulares -> desbloqueia automaticamente a 5ª Obra Bônus!
      let bonusDesbloqueada: any = null;
      const totalRegularesAgora = regulares.filter((o) => setColetadas.has(Number(o.id)) || Number(o.id) === Number(proximaObra.id)).length;
      if (totalRegularesAgora >= regulares.length && obraBonus && !setColetadas.has(Number(obraBonus.id))) {
        await tx.run(
          `INSERT INTO coletas (jogador_id, mostra_id, rodada_id, ponto_id, artista_id, obra_id, anuncio_titulo, anuncio_tipo, anuncio_cta, eh_bonus)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [jog.id, mostra.id, rodada?.id ?? null, ponto.id, artistaRow.id, obraBonus.id, anuncioTitulo, anuncioTipo, anuncioCta, boolVal(true)]
        );
        bonusDesbloqueada = obraBonus;
        if (!jog.apenas_colecionador) {
          pontosGanhos += ptsBonus;
          await tx.run(
            `INSERT INTO extrato_pontuacao (mostra_id, rodada_id, usuario_nome, usuario_email, tipo_evento, referencia, pontos_delta, status, motivo)
             VALUES (?, ?, ?, ?, 'COMPLETAR_ARTISTA', ?, ?, 'VALIDO', ?)`,
            [
              mostra.id,
              rodada?.id ?? null,
              jog.nome,
              jog.email,
              `${artistaRow.nome_artistico} — Obra Bônus "${obraBonus.titulo}" desbloqueada!`,
              ptsBonus,
              '4 obras regulares coletadas; 5ª Obra Bônus liberada automaticamente',
            ]
          );
        }
      }

      return { coletaId: colInfo.lastInsertRowid, pontosGanhos, bonusDesbloqueada };
    });

    const bairroPonto = await obterOuPreencherBairroPonto({
      id: ponto.id,
      bairro: ponto.bairro,
      latitude: ponto.latitude,
      longitude: ponto.longitude,
    });

    // Verifica se existe Pesquisa de Perfil ou Quiz geolocalizado elegível para este Ponto de Arte!
    const formularioPonto = await buscarFormularioElegivelNoPonto({
      cidadeId: Number(ponto.cidade_id || jog.cidade_id || 1),
      jogadorId: Number(jog.id),
      pontoId: Number(ponto.id),
      pontoCategoria: String(ponto.categoria || ''),
    });

    res.status(201).json({
      ja_completo: false,
      coleta_id: resultado.coletaId,
      pontos_ganhos: resultado.pontosGanhos,
      obra: {
        id: Number(proximaObra.id),
        titulo: proximaObra.titulo,
        tipo_midia: proximaObra.tipo_midia,
        arquivo_url: proximaObra.arquivo_url || '',
        eh_bonus: false,
      },
      obra_bonus_desbloqueada: resultado.bonusDesbloqueada
        ? { id: Number(resultado.bonusDesbloqueada.id), titulo: resultado.bonusDesbloqueada.titulo }
        : null,
      artista: {
        id: Number(artistaRow.id),
        nome_artistico: artistaRow.nome_artistico,
        minibio: artistaRow.minibio || '',
        foto_url: artistaRow.foto_url || '',
      },
      anuncio: { titulo: anuncioTitulo, tipo: anuncioTipo, cta_url: anuncioCta },
      ponto: { id: Number(ponto.id), descricao: ponto.descricao, bairro: bairroPonto },
      formulario_ponto: formularioPonto,
    });
  })
);

// ======================== ÁLBUM DO JOGADOR ========================

mobileRouter.get(
  '/album',
  exigirJogador,
  wrap(async (req, res) => {
    const jog = await database.get('SELECT * FROM jogadores WHERE id = ?', [req.jogador.id]);
    const { mostra } = await getMostraERodadaAtiva(Number(jog?.cidade_id || 1));
    if (!mostra) {
      res.json({ mostra: null, artistas: [], total_coletadas: 0, total_possiveis: 0 });
      return;
    }

    const artistas = await database.all(
      `SELECT a.*, l.nome AS linguagem_nome, l.sigla AS linguagem_sigla
       FROM artistas a LEFT JOIN linguagens l ON l.id = a.linguagem_id
       WHERE a.ativo = ? ORDER BY a.nome_artistico ASC`,
      [boolVal(true)]
    );
    const obras = await database.all('SELECT * FROM obras ORDER BY artista_id ASC, ordem ASC');
    const coletas = await database.all(
      `SELECT c.*, p.descricao AS ponto_descricao, p.bairro AS ponto_bairro
       FROM coletas c LEFT JOIN pontos p ON p.id = c.ponto_id
       WHERE c.jogador_id = ? AND c.mostra_id = ?`,
      [jog.id, mostra.id]
    );
    const coletaPorObra = new Map(coletas.map((c) => [Number(c.obra_id), c]));

    const artistasAlbum = artistas.map((a) => {
      const suasObras = obras
        .filter((o) => Number(o.artista_id) === Number(a.id))
        .map((o) => {
          const col = coletaPorObra.get(Number(o.id));
          return {
            id: Number(o.id),
            titulo: o.titulo,
            subtitulo: o.subtitulo || '',
            descricao: o.descricao || '',
            tipo_midia: o.tipo_midia,
            eh_bonus: Boolean(o.eh_bonus),
            arquivo_url: o.arquivo_url || '',
            coletada: Boolean(col),
            coleta_id: col ? Number(col.id) : null,
            coletado_em: col?.coletado_em || null,
            ponto_descricao: col?.ponto_descricao || '',
            ponto_bairro: col?.ponto_bairro || '',
            anuncio: col
              ? { titulo: col.anuncio_titulo, tipo: col.anuncio_tipo, cta_url: col.anuncio_cta }
              : null,
          };
        });
      return {
        id: Number(a.id),
        nome_completo: a.nome_completo,
        nome_artistico: a.nome_artistico,
        linguagem_nome: a.linguagem_nome || '',
        linguagem_sigla: a.linguagem_sigla || '',
        dominio_publico: Boolean(a.dominio_publico),
        minibio: a.minibio || '',
        foto_url: a.foto_url || '',
        coletadas: suasObras.filter((o) => o.coletada).length,
        obras: suasObras,
      };
    });

    const totalColetadas = artistasAlbum.reduce((s, a) => s + a.coletadas, 0);
    const totalPossiveis = artistasAlbum.reduce((s, a) => s + a.obras.length, 0);

    res.json({
      mostra: { id: Number(mostra.id), codigo: mostra.codigo, titulo: mostra.titulo },
      total_coletadas: totalColetadas,
      total_possiveis: totalPossiveis,
      artistas: artistasAlbum,
    });
  })
);

// ======================== COMPARTILHAMENTO + LINK RASTREÁVEL (2× NO 1º CLIQUE) ========================

mobileRouter.post(
  '/compartilhar',
  exigirJogador,
  wrap(async (req, res) => {
    const { coleta_id, canal = 'whatsapp' } = req.body ?? {};
    const coleta = await database.get('SELECT * FROM coletas WHERE id = ? AND jogador_id = ?', [
      Number(coleta_id),
      req.jogador.id,
    ]);
    if (!coleta) {
      res.status(404).json({ erro: 'Obra não encontrada no seu álbum.' });
      return;
    }

    const codigo = crypto.randomBytes(4).toString('base64url').slice(0, 6);
    await database.run(
      `INSERT INTO links_rastreaveis (codigo, jogador_id, mostra_id, coleta_id, obra_id, ponto_id, anuncio_titulo, canal)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      [codigo, req.jogador.id, coleta.mostra_id, coleta.id, coleta.obra_id, coleta.ponto_id, coleta.anuncio_titulo, String(canal)]
    );

    res.status(201).json({
      codigo,
      url_curta: `${PUBLIC_SITE_URL}/o/${codigo}`,
      canal,
      aviso_pontuacao: 'Ganhe pontos em dobro (2×) no 1º clique único válido de um amigo neste link!',
    });
  })
);

// Registra acesso ao link rastreável (com proteção antifraude + regra 2× no 1º clique!)
mobileRouter.post(
  '/link/:codigo/clique',
  wrap(async (req, res) => {
    const { codigo } = req.params;
    const { visitante_id = 'visitante-anonimo', eh_proprio_jogador = false } = req.body ?? {};

    const link = await database.get(
      `SELECT l.*, j.nome AS jogador_nome, j.email AS jogador_email, j.apenas_colecionador, o.titulo AS obra_titulo, o.eh_bonus
       FROM links_rastreaveis l
       JOIN jogadores j ON j.id = l.jogador_id
       JOIN obras o ON o.id = l.obra_id
       WHERE l.codigo = ?`,
      [codigo]
    );
    if (!link) {
      res.status(404).json({ erro: 'Link rastreável não encontrado.' });
      return;
    }

    const ipUaRaw = `${req.ip || 'web'}|${req.headers['user-agent'] || ''}`;
    const visitanteHash = crypto.createHash('sha256').update(String(visitante_id)).digest('hex').slice(0, 16);
    const ipUaHash = crypto.createHash('sha256').update(ipUaRaw).digest('hex').slice(0, 16);

    // Antifraude 1: próprio jogador clicando no próprio link
    if (eh_proprio_jogador) {
      await database.run(
        `INSERT INTO cliques_links (link_id, visitante_hash, eh_proprio_jogador, valido, pontos_gerados, motivo)
         VALUES (?, ?, ?, ?, 0, ?)`,
        [link.id, visitanteHash, boolVal(true), boolVal(false), 'Auto-clique bloqueado pelo antifraude']
      );
      await database.run(
        `INSERT INTO extrato_pontuacao (mostra_id, usuario_nome, usuario_email, tipo_evento, referencia, pontos_delta, status, motivo)
         VALUES (?, ?, ?, 'CLIQUE_LINK_OBRA', ?, 0, 'BLOQUEADO_ANTIFRAUDE', ?)`,
        [link.mostra_id, link.jogador_nome, link.jogador_email, `Link artdoor.com.br/o/${codigo} (${link.obra_titulo})`, 'Auto-clique detectado (mesmo dispositivo do jogador)']
      );
      res.json({ valido: false, pontos_gerados: 0, motivo: 'Auto-clique não pontua (registrado no extrato para auditoria).' });
      return;
    }

    // Antifraude 2: 1 clique pontuável por dispositivo naquele link OU na mesma obra do mesmo jogador
    const repetido = await database.get(
      `SELECT cl.id
       FROM cliques_links cl
       JOIN links_rastreaveis l2 ON l2.id = cl.link_id
       WHERE l2.jogador_id = ? AND l2.obra_id = ?
         AND cl.visitante_hash IN (?, ?)
         AND cl.valido = ?
       LIMIT 1`,
      [link.jogador_id, link.obra_id, visitanteHash, ipUaHash, boolVal(true)]
    );
    if (repetido) {
      await database.run(
        `INSERT INTO cliques_links (link_id, visitante_hash, eh_proprio_jogador, valido, pontos_gerados, motivo)
         VALUES (?, ?, ?, ?, 0, ?)`,
        [link.id, visitanteHash, boolVal(false), boolVal(false), 'Clique repetido do mesmo dispositivo bloqueado (limite: 1 clique pontuável por dispositivo)']
      );
      res.json({
        valido: false,
        pontos_gerados: 0,
        motivo: 'Este dispositivo já contabilizou ponto nesta obra (limite de 1 clique pontuável por dispositivo).',
      });
      return;
    }

    const codRegra = link.eh_bonus ? 'CLIQUE_LINK_OBRA_BONUS' : 'CLIQUE_LINK_OBRA';
    const regra = await database.get('SELECT pontos, multiplicador_primeiro_clique, limite_por_obra FROM regras_pontuacao WHERE codigo = ?', [codRegra]);
    const basePts = Number(regra?.pontos ?? 15);
    const mult1 = Number(regra?.multiplicador_primeiro_clique ?? 2);
    const limite = Number(regra?.limite_por_obra ?? 10);

    if (Number(link.total_cliques_validos) >= limite) {
      res.json({ valido: false, pontos_gerados: 0, motivo: `Limite máximo de ${limite} visualizações pontuáveis atingido para esta obra.` });
      return;
    }

    const ehPrimeiro = Number(link.total_cliques_validos) === 0;
    const pontos = link.apenas_colecionador ? 0 : Math.round(ehPrimeiro ? basePts * mult1 : basePts);
    const motivo = ehPrimeiro
      ? `1º clique único válido — pontuação em dobro (${basePts} × ${mult1})`
      : `Visualização única válida no link rastreável`;

    await withTransaction(async (tx) => {
      await tx.run(
        'INSERT INTO cliques_links (link_id, visitante_hash, eh_proprio_jogador, valido, pontos_gerados, motivo) VALUES (?, ?, ?, ?, ?, ?)',
        [link.id, visitanteHash, boolVal(false), boolVal(true), pontos, motivo]
      );
      await tx.run('UPDATE links_rastreaveis SET total_cliques_validos = total_cliques_validos + 1 WHERE id = ?', [link.id]);
      if (pontos > 0) {
        await tx.run(
          `INSERT INTO extrato_pontuacao (mostra_id, usuario_nome, usuario_email, tipo_evento, referencia, pontos_delta, status, motivo)
           VALUES (?, ?, ?, ?, ?, ?, 'VALIDO', ?)`,
          [link.mostra_id, link.jogador_nome, link.jogador_email, codRegra, `Link artdoor.com.br/o/${codigo} (${link.obra_titulo})`, pontos, motivo]
        );
      }
    });

    res.json({ valido: true, primeiro_clique_dobro: ehPrimeiro, pontos_gerados: pontos, motivo });
  })
);

// ======================== CLUBE DE PONTOS (DROP CULTURAL), RANKING HONORÍFICO E MEU EXTRATO ========================

const DIAS_SEMANA_MAP: Record<string, number> = {
  domingo: 0,
  segunda: 1,
  terca: 2,
  quarta: 3,
  quinta: 4,
  sexta: 5,
  sabado: 6,
};

async function getDropConfig() {
  const rows = await database.all(
    "SELECT chave, valor FROM configuracoes_sistema WHERE chave IN ('drop_dia_semana', 'drop_horario', 'drop_modo_teste_aberto')"
  );
  const map = Object.fromEntries(rows.map((r) => [r.chave, String(r.valor)]));
  const diaSemana = (map.drop_dia_semana || 'quinta').toLowerCase();
  const horario = map.drop_horario || '19:00';
  const modoTesteAberto = (map.drop_modo_teste_aberto ?? 'true') === 'true';

  // Verifica janela semanal no fuso America/Bahia (UTC-3): do dia/hora do Drop (ex.: quinta 19h) até domingo 23:59
  let abertoAgora = modoTesteAberto;
  if (!modoTesteAberto) {
    const agoraBr = new Date(Date.now() - 3 * 3600 * 1000);
    const diaAtual = agoraBr.getUTCDay(); // 0=dom, 1=seg, ..., 4=qui, 5=sex, 6=sab
    const horaAtualMin = agoraBr.getUTCHours() * 60 + agoraBr.getUTCMinutes();
    const diaAlvo = DIAS_SEMANA_MAP[diaSemana] ?? 4;
    const [hStr, mStr] = horario.split(':');
    const horaAlvoMin = Number(hStr || 19) * 60 + Number(mStr || 0);
    if (diaAtual === 0) {
      abertoAgora = true; // domingo fica aberto até 23:59
    } else if (diaAtual > diaAlvo) {
      abertoAgora = true;
    } else if (diaAtual === diaAlvo && horaAtualMin >= horaAlvoMin) {
      abertoAgora = true;
    }
  }

  return {
    dia_semana: diaSemana,
    horario,
    modo_teste_aberto: modoTesteAberto,
    aberto_agora: abertoAgora,
  };
}

mobileRouter.get(
  '/ranking',
  exigirJogador,
  wrap(async (req, res) => {
    const jog = await database.get('SELECT * FROM jogadores WHERE id = ?', [req.jogador.id]);
    const { mostra, rodada } = await getMostraERodadaAtiva(Number(jog?.cidade_id || 1));
    const dropConfig = await getDropConfig();
    if (!mostra) {
      res.json({
        mostra: null,
        modelo_premiacao: 'clube_pontos_drop',
        drop_config: dropConfig,
        primeiro_colocado_pontos: 0,
        minha_pontuacao: 0,
        minha_posicao: null,
        premios: [],
      });
      return;
    }

    const rankingRows = await database.all(
      `SELECT lower(usuario_email) AS email, COALESCE(SUM(pontos_delta), 0) AS pontos
       FROM extrato_pontuacao
       WHERE mostra_id = ? AND status = 'VALIDO'
       GROUP BY lower(usuario_email)
       ORDER BY pontos DESC`,
      [mostra.id]
    );

    const primeiroPontos = rankingRows.length > 0 ? Math.max(0, Number(rankingRows[0].pontos)) : 0;
    const minhaIdx = rankingRows.findIndex((r) => r.email === String(jog.email).toLowerCase());
    const minhaPontuacao = minhaIdx >= 0 ? Math.max(0, Number(rankingRows[minhaIdx].pontos)) : 0;

    const premios = await database.all(
      `SELECT pr.*, pa.nome AS parceiro_nome, r.codigo AS rodada_codigo
       FROM premios pr
       LEFT JOIN parceiros pa ON pa.id = pr.parceiro_id
       LEFT JOIN rodadas r ON r.id = pr.rodada_id
       WHERE pr.mostra_id = ?
       ORDER BY COALESCE(r.numero, 999) ASC, pr.id DESC`,
      [mostra.id]
    );

    const cidadeRowRk = await database.get('SELECT nome FROM cidades WHERE id = ?', [Number(jog?.cidade_id || 1)]);
    const cidadeNomeRk = String(cidadeRowRk?.nome || 'Salvador').trim();
    const hashtagCidade = gerarHashtagCidade(cidadeNomeRk);
    const regraFoto = await database.get("SELECT pontos FROM regras_pontuacao WHERE codigo = 'FOTO_PREMIO_HASHTAG'");
    const pontosFotoPremio = Number(regraFoto?.pontos ?? 30);

    const meusResgates = await database.all(
      `SELECT rp.*, pr.nome AS premio_nome, pa.nome AS parceiro_nome,
              fp.id AS foto_id, fp.status AS foto_status, fp.codigo_link AS foto_codigo_link,
              fp.foto_url AS foto_url, fp.hashtag AS foto_hashtag, fp.autorizou_repost AS foto_autorizou_repost,
              fp.pontos_creditados AS foto_pontos_creditados, fp.motivo_recusa AS foto_motivo_recusa
       FROM resgates_premios rp
       JOIN premios pr ON pr.id = rp.premio_id
       LEFT JOIN parceiros pa ON pa.id = pr.parceiro_id
       LEFT JOIN fotos_premios fp ON fp.resgate_id = rp.id
       WHERE rp.jogador_id = ? AND rp.mostra_id = ?
       ORDER BY rp.id DESC`,
      [jog.id, mostra.id]
    );

    const siteBase = (process.env.PUBLIC_SITE_URL || 'https://artdoor-site.onrender.com').replace(/\/+$/, '');

    res.json({
      mostra: { id: Number(mostra.id), codigo: mostra.codigo, titulo: mostra.titulo },
      rodada: rodada ? { id: Number(rodada.id), codigo: rodada.codigo } : null,
      cidade_nome: cidadeNomeRk,
      hashtag_cidade: hashtagCidade,
      pontos_foto_premio: pontosFotoPremio,
      site_base_url: siteBase,
      modelo_premiacao: 'clube_pontos_drop',
      drop_config: dropConfig,
      apenas_colecionador: Boolean(jog.apenas_colecionador),
      primeiro_colocado_pontos: primeiroPontos,
      minha_pontuacao: minhaPontuacao,
      minha_posicao: jog.apenas_colecionador ? null : minhaIdx >= 0 ? minhaIdx + 1 : rankingRows.length + 1,
      premios: premios.map((p) => {
        const custo = Number(p.custo_pontos ?? 300) || 300;
        const estTotal = Number(p.estoque_total ?? 5) || 5;
        const estDisp = Number(p.estoque_disponivel ?? estTotal);
        const imediato = Boolean(p.resgate_imediato);
        return {
          ...p,
          id: Number(p.id),
          custo_pontos: custo,
          estoque_total: estTotal,
          estoque_disponivel: estDisp,
          resgate_imediato: imediato,
          liberado_agora: imediato || dropConfig.aberto_agora,
          pode_resgatar: !jog.apenas_colecionador && (imediato || dropConfig.aberto_agora) && estDisp > 0 && minhaPontuacao >= custo,
        };
      }),
      meus_resgates: meusResgates.map((r) => ({
        ...r,
        id: Number(r.id),
        foto_premio: r.foto_id
          ? {
              id: Number(r.foto_id),
              status: r.foto_status,
              codigo_link: r.foto_codigo_link,
              link_rastreavel: `${siteBase}/p/${r.foto_codigo_link}`,
              foto_url: r.foto_url || '',
              hashtag: r.foto_hashtag || hashtagCidade,
              autorizou_repost: Boolean(r.foto_autorizou_repost),
              pontos_creditados: Number(r.foto_pontos_creditados || 0),
              motivo_recusa: r.foto_motivo_recusa || '',
            }
          : null,
      })),
    });
  })
);

// Upload da foto com o prêmio carimbada (galo + #artdoor + link rastreável) com travas LGPD -> fila de aprovação da KEN (Opção A)
mobileRouter.post('/premios/foto', exigirJogador, (req: any, res: any) => {
  uploadFotoPremio.single('foto')(req, res, async (err: any) => {
    if (err) {
      if (err.code === 'LIMIT_FILE_SIZE') {
        res.status(400).json({ erro: 'A foto excede o limite máximo de 8 MB.' });
        return;
      }
      res.status(400).json({ erro: err.message || 'Falha ao processar a foto.' });
      return;
    }
    try {
      const resgateId = Number(req.body?.resgate_id || 0);
      const declarouMaioridade = String(req.body?.declarou_maioridade || '').toLowerCase() === 'true';
      const autorizouRepost = String(req.body?.autorizou_repost || '').toLowerCase() === 'true';
      const codigoSugerido = String(req.body?.codigo_link || '')
        .trim()
        .replace(/[^a-zA-Z0-9_-]/g, '')
        .slice(0, 24);

      if (!resgateId) {
        res.status(400).json({ erro: 'Informe o prêmio resgatado.' });
        return;
      }
      if (!declarouMaioridade) {
        res.status(400).json({
          erro: 'Para sua segurança (LGPD), confirme a declaração de maioridade / ausência de menores e terceiros sem autorização.',
        });
        return;
      }
      if (!req.file) {
        res.status(400).json({ erro: 'Nenhuma foto enviada.' });
        return;
      }

      const resgate = await database.get(
        `SELECT rp.*, pr.nome AS premio_nome, j.cidade_id
         FROM resgates_premios rp
         JOIN premios pr ON pr.id = rp.premio_id
         JOIN jogadores j ON j.id = rp.jogador_id
         WHERE rp.id = ? AND rp.jogador_id = ?`,
        [resgateId, req.jogador.id]
      );
      if (!resgate) {
        res.status(404).json({ erro: 'Prêmio resgatado não encontrado para sua conta.' });
        return;
      }

      const existente = await database.get('SELECT * FROM fotos_premios WHERE resgate_id = ?', [resgateId]);
      if (existente && existente.status === 'aprovada') {
        res.status(409).json({ erro: 'Você já recebeu os pontos pela foto deste prêmio (limite: 1× por prêmio).' });
        return;
      }
      if (existente && existente.status === 'pendente') {
        res.status(409).json({ erro: 'Já existe uma foto deste prêmio aguardando aprovação da KEN.' });
        return;
      }

      const cidadeRow = await database.get('SELECT nome FROM cidades WHERE id = ?', [Number(resgate.cidade_id || 1)]);
      const cidadeNome = String(cidadeRow?.nome || 'Salvador').trim();
      const hashtag = gerarHashtagCidade(cidadeNome);
      const codigoLink = codigoSugerido || `p${crypto.randomBytes(4).toString('hex')}`;

      const salvo = await salvarMidiaPermanente({
        buffer: req.file.buffer,
        originalname: req.file.originalname || `premio_${resgateId}.jpg`,
        mimetype: req.file.mimetype || 'image/jpeg',
        pasta: 'geral',
        req,
      });

      if (existente && existente.status === 'recusada') {
        await database.run(
          `UPDATE fotos_premios
           SET foto_url = ?, codigo_link = ?, hashtag = ?, declarou_maioridade_terceiros = ?,
               autorizou_repost = ?, status = 'pendente', motivo_recusa = '', avaliado_em = NULL
           WHERE id = ?`,
          [salvo.url, codigoLink, hashtag, boolVal(true), boolVal(autorizouRepost), Number(existente.id)]
        );
      } else {
        await database.run(
          `INSERT INTO fotos_premios
            (resgate_id, jogador_id, mostra_id, cidade_nome, premio_nome, codigo_link, foto_url, hashtag,
             declarou_maioridade_terceiros, autorizou_repost, status)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'pendente')`,
          [
            resgateId,
            req.jogador.id,
            Number(resgate.mostra_id),
            cidadeNome,
            String(resgate.premio_nome || 'Prêmio Cultural'),
            codigoLink,
            salvo.url,
            hashtag,
            boolVal(true),
            boolVal(autorizouRepost),
          ]
        );
      }

      const registro = await database.get('SELECT * FROM fotos_premios WHERE resgate_id = ?', [resgateId]);
      const siteBase = (process.env.PUBLIC_SITE_URL || 'https://artdoor-site.onrender.com').replace(/\/+$/, '');
      res.status(201).json({
        ok: true,
        mensagem: 'Foto enviada para aprovação da KEN! Assim que validada, os pontos entram no seu Extrato.',
        link_rastreavel: `${siteBase}/p/${registro.codigo_link}`,
        foto_premio: {
          ...registro,
          id: Number(registro.id),
          autorizou_repost: Boolean(registro.autorizou_repost),
        },
      });
    } catch (e: any) {
      console.error('Erro ao salvar foto do prêmio:', e);
      res.status(500).json({ erro: e?.message || 'Erro ao enviar foto do prêmio.' });
    }
  });
});

// Caminho A — Clube de Pontos + Drop Cultural: debita preço fixo do prêmio com trava atômica de estoque
mobileRouter.post(
  '/resgatar-premio',
  exigirJogador,
  wrap(async (req, res) => {
    const { premio_id } = req.body ?? {};
    const jog = await database.get('SELECT * FROM jogadores WHERE id = ?', [req.jogador.id]);
    const premio = await database.get('SELECT * FROM premios WHERE id = ?', [Number(premio_id)]);
    if (!jog || !premio) {
      res.status(404).json({ erro: 'Prêmio não encontrado.' });
      return;
    }
    if (jog.apenas_colecionador) {
      res.status(400).json({ erro: 'Desative o modo "Apenas Colecionador" no seu perfil para resgatar recompensas culturais.' });
      return;
    }

    const dropConfig = await getDropConfig();
    if (!premio.resgate_imediato && !dropConfig.aberto_agora) {
      res.status(400).json({
        erro: `O Drop Cultural abre toda ${dropConfig.dia_semana}-feira às ${dropConfig.horario}. Continue acumulando pontos!`,
      });
      return;
    }

    const custoPontos = Number(premio.custo_pontos ?? 300) || 300;
    const saldoAtual = await getPontuacaoJogador(jog.email, Number(premio.mostra_id));
    if (saldoAtual < custoPontos) {
      res.status(400).json({
        erro: `Saldo insuficiente: este prêmio custa ${custoPontos} pontos e você possui ${saldoAtual} pts (faltam ${custoPontos - saldoAtual} pts).`,
      });
      return;
    }

    const codigoVoucher = `ART-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;

    try {
      const resultado = await withTransaction(async (tx) => {
        // Trava atômica de estoque: impede duas pessoas resgatarem a última unidade ao mesmo tempo
        const upd = await tx.run(
          'UPDATE premios SET estoque_disponivel = estoque_disponivel - 1 WHERE id = ? AND estoque_disponivel > 0',
          [premio.id]
        );
        if (upd.changes === 0) {
          const err: any = new Error('Que pena! O estoque deste prêmio esgotou nesta rodada. Seus pontos permanecem intactos na carteira!');
          err.status = 409;
          throw err;
        }

        await tx.run(
          `INSERT INTO resgates_premios (jogador_id, mostra_id, premio_id, codigo_voucher, pontos_trocados, percentual_aplicado, status)
           VALUES (?, ?, ?, ?, ?, 0, 'RESGATADO')`,
          [jog.id, premio.mostra_id, premio.id, codigoVoucher, custoPontos]
        );
        await tx.run(
          `INSERT INTO extrato_pontuacao (mostra_id, rodada_id, usuario_nome, usuario_email, tipo_evento, referencia, pontos_delta, status, motivo)
           VALUES (?, ?, ?, ?, 'RESGATE_PREMIO', ?, ?, 'VALIDO', ?)`,
          [
            premio.mostra_id,
            premio.rodada_id,
            jog.nome,
            jog.email,
            `Resgate Drop Cultural: ${premio.nome} (Voucher ${codigoVoucher})`,
            -custoPontos,
            `Troca direta no Clube de Pontos (${custoPontos} pts fixos — saldo restante: ${saldoAtual - custoPontos} pts)`,
          ]
        );
        const atualizado = await tx.get('SELECT estoque_disponivel FROM premios WHERE id = ?', [premio.id]);
        return { estoque_restante: Number(atualizado?.estoque_disponivel ?? 0) };
      });

      res.status(201).json({
        codigo_voucher: codigoVoucher,
        pontos_trocados: custoPontos,
        saldo_restante: saldoAtual - custoPontos,
        estoque_restante: resultado.estoque_restante,
      });
    } catch (err: any) {
      if (err?.status === 409) {
        res.status(409).json({ erro: err.message });
        return;
      }
      throw err;
    }
  })
);

mobileRouter.get(
  '/notificacoes/cliques',
  exigirJogador,
  wrap(async (req, res) => {
    const jog = await database.get('SELECT email, notif_prefs_json FROM jogadores WHERE id = ?', [req.jogador.id]);
    if (!jog) {
      res.status(404).json({ erro: 'Jogador não encontrado.' });
      return;
    }
    const emailNorm = String(jog.email).toLowerCase();
    const desdeId = Number(req.query.desde_id || 0);
    const prefs = parseNotifPrefs(jog.notif_prefs_json);

    // Na 1ª chamada (sem desde_id), retorna apenas o maior ID atual para não disparar histórico antigo
    if (!desdeId) {
      const ult = await database.get(
        `SELECT COALESCE(MAX(id), 0) AS max_id
         FROM extrato_pontuacao
         WHERE lower(usuario_email) = ?
           AND tipo_evento IN ('CLIQUE_LINK_OBRA', 'CLIQUE_LINK_OBRA_BONUS', 'DIVULGACAO_ARTDOOR')
           AND status = 'VALIDO'
           AND pontos_delta > 0`,
        [emailNorm]
      );
      res.json({ ultimo_id: Number(ult?.max_id || 0), novos: [], notif_prefs: prefs });
      return;
    }

    const novos = await database.all(
      `SELECT id, tipo_evento, referencia, pontos_delta, motivo, criado_em
       FROM extrato_pontuacao
       WHERE lower(usuario_email) = ?
         AND tipo_evento IN ('CLIQUE_LINK_OBRA', 'CLIQUE_LINK_OBRA_BONUS', 'DIVULGACAO_ARTDOOR')
         AND status = 'VALIDO'
         AND pontos_delta > 0
         AND id > ?
       ORDER BY id ASC
       LIMIT 10`,
      [emailNorm, desdeId]
    );

    const ultimoId = novos.length > 0 ? Number(novos[novos.length - 1].id) : desdeId;
    res.json({
      ultimo_id: ultimoId,
      notif_prefs: prefs,
      novos: novos.map((n) => ({
        id: Number(n.id),
        pontos_delta: Number(n.pontos_delta),
        referencia: n.referencia,
        motivo: n.motivo,
        criado_em: n.criado_em,
      })),
    });
  })
);

mobileRouter.get(
  '/extrato',
  exigirJogador,
  wrap(async (req, res) => {
    const jog = await database.get('SELECT * FROM jogadores WHERE id = ?', [req.jogador.id]);
    const { mostra } = await getMostraERodadaAtiva(Number(jog?.cidade_id || 1));
    const itens = await database.all(
      'SELECT * FROM extrato_pontuacao WHERE lower(usuario_email) = ? ORDER BY id DESC LIMIT 100',
      [String(jog.email).toLowerCase()]
    );
    const saldo = mostra ? await getPontuacaoJogador(jog.email, Number(mostra.id)) : 0;
    res.json({
      saldo_mostra_atual: saldo,
      itens: itens.map((i) => ({ ...i, id: Number(i.id), pontos_delta: Number(i.pontos_delta) })),
    });
  })
);

// Pesquisas de Perfil (anônimas LGPD) & Quizzes Culturais ativos na cidade do jogador
mobileRouter.get(
  '/formularios',
  exigirJogador,
  wrap(async (req, res) => {
    const jog = await database.get('SELECT id, cidade_id FROM jogadores WHERE id = ?', [req.jogador.id]);
    const cidadeId = Number(jog?.cidade_id || 1);

    const rows = await database.all(
      `SELECT * FROM formularios_interativos
       WHERE cidade_id = ? AND ativo = ?
       ORDER BY id DESC`,
      [cidadeId, boolVal(true)]
    );

    const participacoes = await database.all(
      'SELECT formulario_id, ponto_id, acertos, total_perguntas, pontos_creditados FROM formularios_participacoes WHERE jogador_id = ?',
      [jog.id]
    );

    const lista = rows
      .filter((r) => String(r.escopo_entrega) === 'geral_app' || String(r.tipo) === 'quiz')
      .map((r) => {
        const fid = Number(r.id);
        const part = participacoes.find((p) => Number(p.formulario_id) === fid && !p.ponto_id) ||
          (r.tipo === 'quiz' ? participacoes.find((p) => Number(p.formulario_id) === fid) : null);
        let perguntas: PerguntaFormulario[] = [];
        try {
          perguntas = JSON.parse(String(r.perguntas_json || '[]'));
        } catch {
          perguntas = [];
        }
        return {
          id: fid,
          tipo: r.tipo === 'quiz' ? 'quiz' : 'pesquisa',
          titulo: r.titulo,
          descricao: r.descricao || '',
          pontuacao: Number(r.pontuacao || 0),
          escopo_entrega: r.escopo_entrega,
          ja_respondido: Boolean(part),
          acertos: part?.acertos !== null && part?.acertos !== undefined ? Number(part.acertos) : null,
          total_perguntas: perguntas.length,
          perguntas: perguntas.map((q) => ({
            id: q.id,
            enunciado: q.enunciado,
            tipo_resposta: q.tipo_resposta,
            opcoes: q.opcoes || [],
          })),
        };
      });

    res.json(lista);
  })
);

mobileRouter.post(
  '/formularios/:id/responder',
  exigirJogador,
  wrap(async (req, res) => {
    const fid = Number(req.params.id);
    const { ponto_id = null, respostas = {} } = req.body ?? {};

    const jog = await database.get('SELECT * FROM jogadores WHERE id = ?', [req.jogador.id]);
    const form = await database.get('SELECT * FROM formularios_interativos WHERE id = ? AND ativo = ?', [
      fid,
      boolVal(true),
    ]);
    if (!form) {
      res.status(404).json({ erro: 'Pesquisa ou Quiz não encontrado ou já encerrado.' });
      return;
    }

    const { mostra, rodada } = await getMostraERodadaAtiva(Number(jog?.cidade_id || 1));
    const pontoIdNum = ponto_id ? Number(ponto_id) : null;

    // Impede duplicidade de pontuação (em pesquisa: 1x por ponto; em quiz: 1x global)
    const jaExiste =
      form.tipo === 'quiz'
        ? await database.get(
            'SELECT id FROM formularios_participacoes WHERE formulario_id = ? AND jogador_id = ? LIMIT 1',
            [fid, jog.id]
          )
        : pontoIdNum
        ? await database.get(
            'SELECT id FROM formularios_participacoes WHERE formulario_id = ? AND jogador_id = ? AND ponto_id = ? LIMIT 1',
            [fid, jog.id, pontoIdNum]
          )
        : await database.get(
            'SELECT id FROM formularios_participacoes WHERE formulario_id = ? AND jogador_id = ? AND ponto_id IS NULL LIMIT 1',
            [fid, jog.id]
          );

    if (jaExiste) {
      res.status(409).json({ erro: 'Você já respondeu a este questionário.' });
      return;
    }

    let perguntas: PerguntaFormulario[] = [];
    try {
      perguntas = JSON.parse(String(form.perguntas_json || '[]'));
    } catch {
      perguntas = [];
    }

    let categoriaPonto = '';
    let bairroPonto = '';
    if (pontoIdNum) {
      const pt = await database.get('SELECT id, categoria, bairro, latitude, longitude FROM pontos WHERE id = ?', [pontoIdNum]);
      if (pt) {
        categoriaPonto = String(pt.categoria || '');
        bairroPonto = await obterOuPreencherBairroPonto(pt);
      }
    }

    // Correção educativa caso seja Quiz
    let acertos: number | null = null;
    const correcao: Array<{
      pergunta_id: string;
      acertou: boolean;
      correta_opcao: string;
      explicacao: string;
    }> = [];

    if (form.tipo === 'quiz') {
      let ac = 0;
      for (const q of perguntas) {
        const respUser = respostas?.[q.id];
        const idxCorreto = q.correta_idx !== undefined && q.correta_idx !== null ? Number(q.correta_idx) : null;
        const corretaOpcao = idxCorreto !== null && q.opcoes?.[idxCorreto] ? q.opcoes[idxCorreto] : '';
        const acertou = Boolean(corretaOpcao && String(respUser || '').trim() === corretaOpcao);
        if (acertou) ac += 1;
        correcao.push({
          pergunta_id: q.id,
          acertou,
          correta_opcao: corretaOpcao,
          explicacao: q.explicacao || '',
        });
      }
      acertos = ac;
    }

    const pts = jog.apenas_colecionador ? 0 : Math.max(0, Number(form.pontuacao || (form.tipo === 'quiz' ? 20 : 120)));
    const codEvento = form.tipo === 'quiz' ? 'QUIZ_ARTES' : 'PESQUISA_PERFIL';

    await withTransaction(async (tx) => {
      // 1) Respostas 100% ANÔNIMAS (LGPD: zero jogador_id, zero e-mail, apenas ponto_id/categoria/bairro)
      await tx.run(
        `INSERT INTO formularios_respostas_anonimas (formulario_id, ponto_id, categoria_ponto, bairro_ponto, respostas_json)
         VALUES (?, ?, ?, ?, ?)`,
        [fid, pontoIdNum, categoriaPonto, bairroPonto, JSON.stringify(respostas || {})]
      );

      // 2) Recibo de participação separado (apenas para controle de 1× pontuação)
      await tx.run(
        `INSERT INTO formularios_participacoes (formulario_id, jogador_id, ponto_id, acertos, total_perguntas, pontos_creditados)
         VALUES (?, ?, ?, ?, ?, ?)`,
        [fid, jog.id, pontoIdNum, acertos, perguntas.length, pts]
      );

      // 3) Crédito no Extrato Auditável
      if (pts > 0 && mostra) {
        const refTxt = pontoIdNum
          ? `${form.titulo} (${bairroPonto || categoriaPonto || `Ponto #${pontoIdNum}`})`
          : form.titulo;
        const motivoTxt =
          form.tipo === 'quiz'
            ? `Participação em Quiz Cultural (${acertos ?? 0}/${perguntas.length} acertos — pontua pela participação)`
            : 'Resposta voluntária e anônima (LGPD) em Pesquisa de Perfil de Ponto';
        await tx.run(
          `INSERT INTO extrato_pontuacao (mostra_id, rodada_id, usuario_nome, usuario_email, tipo_evento, referencia, pontos_delta, status, motivo)
           VALUES (?, ?, ?, ?, ?, ?, ?, 'VALIDO', ?)`,
          [mostra.id, rodada?.id ?? null, jog.nome, jog.email, codEvento, refTxt, pts, motivoTxt]
        );
      }
    });

    res.json({
      ok: true,
      tipo: form.tipo,
      pontos_ganhos: pts,
      acertos,
      total_perguntas: perguntas.length,
      correcao,
    });
  })
);

// Quiz Cultural pontuável (pontua pela participação independentemente dos acertos!)
mobileRouter.post(
  '/quiz/responder',
  exigirJogador,
  wrap(async (req, res) => {
    const { titulo_quiz = 'Quiz Cultural ArtDoor', resposta = '' } = req.body ?? {};
    const jog = await database.get('SELECT * FROM jogadores WHERE id = ?', [req.jogador.id]);
    const { mostra, rodada } = await getMostraERodadaAtiva(Number(jog?.cidade_id || 1));
    if (!mostra) {
      res.status(400).json({ erro: 'Nenhuma Mostra ativa.' });
      return;
    }
    const regra = await database.get("SELECT pontos FROM regras_pontuacao WHERE codigo = 'QUIZ_ARTES'");
    const pts = jog.apenas_colecionador ? 0 : Number(regra?.pontos ?? 20);
    if (pts > 0) {
      await database.run(
        `INSERT INTO extrato_pontuacao (mostra_id, rodada_id, usuario_nome, usuario_email, tipo_evento, referencia, pontos_delta, status, motivo)
         VALUES (?, ?, ?, ?, 'QUIZ_ARTES', ?, ?, 'VALIDO', ?)`,
        [mostra.id, rodada?.id ?? null, jog.nome, jog.email, `${titulo_quiz} (Resposta: ${resposta})`, pts, 'Participação em Quiz Cultural (pontua independente de acertos)']
      );
    }
    res.json({ ok: true, pontos_ganhos: pts });
  })
);

function safeJson(raw: string): any[] {
  try {
    const p = JSON.parse(raw || '[]');
    return Array.isArray(p) ? p : [];
  } catch {
    return [];
  }
}
