import { Router } from 'express';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import multer from 'multer';
import { database, isPostgres, withTransaction } from '../database.js';
import { JWT_SECRET } from '../middleware/auth.js';
import { consultarCnpjReceita, formatarCnpj, limparCnpj, validarCnpj } from '../utils/cnpj.js';
import { salvarMidiaPermanente } from '../utils/storage.js';
import {
  calcularLimitesPorCategoria,
  normalizarCategoria,
  sortearPontosComLimitePorCategoria,
} from '../utils/cotaCultural.js';

export const parceirosPortalRouter = Router();
const boolVal = (v: unknown) => (isPostgres ? Boolean(v) : v ? 1 : 0);

const TIPOS_CRIATIVO_ACEITOS = new Set(['image/png', 'image/webp', 'image/jpeg', 'image/jpg']);
const TAMANHO_MAX_CRIATIVO_BYTES = 2 * 1024 * 1024; // 2 MB

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: TAMANHO_MAX_CRIATIVO_BYTES },
  fileFilter: (_req, file, cb) => {
    if (!TIPOS_CRIATIVO_ACEITOS.has(file.mimetype.toLowerCase())) {
      cb(new Error('Formato não suportado. Envie uma imagem PNG, WEBP ou JPG.'));
      return;
    }
    cb(null, true);
  },
});

interface ParceiroPayload {
  id: number;
  parceiro_id: number;
  nome: string;
  email: string;
  escopo: 'parceiro';
}

function exigirParceiro(req: any, res: any, next: any) {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) {
    res.status(401).json({ erro: 'Faça login no Portal do Parceiro Cultural.' });
    return;
  }
  try {
    const decoded = jwt.verify(header.slice(7), JWT_SECRET) as ParceiroPayload;
    if (decoded.escopo !== 'parceiro') {
      res.status(403).json({ erro: 'Token inválido para o Portal do Parceiro.' });
      return;
    }
    req.parceiroUser = decoded;
    next();
  } catch {
    res.status(401).json({ erro: 'Sessão expirada. Entre novamente.' });
  }
}

const wrap =
  (fn: (req: any, res: any) => Promise<any>) => (req: any, res: any) =>
    Promise.resolve(fn(req, res)).catch((err) => {
      console.error('Erro rota parceiros:', err);
      res.status(500).json({ erro: err?.message || 'Erro interno.' });
    });

function mascararNome(nome: string): string {
  const p = String(nome || 'Jogador').trim().split(/\s+/);
  return p.length === 1 ? `${p[0].slice(0, 3)}***` : `${p[0]} ${p[1][0].toUpperCase()}.`;
}

function safeJson(raw: string): any[] {
  try {
    const p = JSON.parse(raw || '[]');
    return Array.isArray(p) ? p : [];
  } catch {
    return [];
  }
}

async function getCfgNum(chave: string, padrao: number): Promise<number> {
  const r = await database.get('SELECT valor FROM configuracoes_sistema WHERE chave = ?', [chave]);
  const n = Number(r?.valor);
  return Number.isFinite(n) ? n : padrao;
}

function shuffleArray<T>(arr: T[]): T[] {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

// ======================== AUTH PARCEIRO ========================

parceirosPortalRouter.post(
  '/cadastro',
  wrap(async (req, res) => {
    const {
      nome,
      razao_social = '',
      cnpj = '',
      situacao_cadastral = '',
      cnae_principal = '',
      cnaes_secundarios = [],
      endereco_completo = '',
      tipo_nome = 'Teatro',
      email,
      senha,
      telefone = '',
    } = req.body ?? {};
    if (!cnpj || !nome || !email || !senha) {
      res.status(400).json({ erro: 'CNPJ, nome do parceiro, e-mail e senha são obrigatórios.' });
      return;
    }

    const cnpjLimpo = limparCnpj(cnpj);
    if (!validarCnpj(cnpjLimpo)) {
      res.status(400).json({ erro: 'CNPJ inválido. Verifique os 14 dígitos informados.' });
      return;
    }

    let situacaoFinal = String(situacao_cadastral || '').toUpperCase().trim();
    let cnaeFinal = String(cnae_principal || '').trim();
    let cnaesSecFinal = Array.isArray(cnaes_secundarios) ? cnaes_secundarios : [];
    let enderecoFinal = String(endereco_completo || '').trim();
    let razaoFinal = String(razao_social || nome).trim();

    if (!situacaoFinal) {
      try {
        const receita = await consultarCnpjReceita(cnpjLimpo);
        situacaoFinal = receita.situacao_cadastral;
        if (!razao_social && receita.razao_social) razaoFinal = receita.razao_social;
        if (!cnaeFinal && receita.cnae_principal.codigo) {
          cnaeFinal = `${receita.cnae_principal.codigo} - ${receita.cnae_principal.descricao}`;
        }
        if (cnaesSecFinal.length === 0) cnaesSecFinal = receita.cnaes_secundarios;
        if (!enderecoFinal) enderecoFinal = receita.endereco.completo;
      } catch {
        res.status(400).json({
          erro: 'Clique em "Buscar CNPJ" antes de concluir o cadastro para validarmos a situação ativa na Receita Federal.',
        });
        return;
      }
    }

    if (situacaoFinal !== 'ATIVA') {
      res.status(400).json({
        erro: `Cadastro bloqueado: o CNPJ informado está com situação cadastral "${situacaoFinal}" na Receita Federal. Apenas instituições com CNPJ ATIVO podem se cadastrar.`,
      });
      return;
    }

    const emailNorm = String(email).trim().toLowerCase();
    const exists = await database.get('SELECT id FROM parceiros_contas WHERE lower(email) = ?', [emailNorm]);
    if (exists) {
      res.status(409).json({ erro: 'Já existe uma conta de parceiro com este e-mail.' });
      return;
    }

    const cidade = await database.get('SELECT id FROM cidades ORDER BY id ASC LIMIT 1');
    const tipoRow = await database.get('SELECT id FROM tipos_parceiro WHERE lower(nome) = ?', [String(tipo_nome).toLowerCase()]);
    const hoje = new Date().toISOString().slice(0, 10);
    const renov = new Date(Date.now() + 180 * 86400 * 1000).toISOString().slice(0, 10);
    const hash = bcrypt.hashSync(String(senha), 10);
    const cnpjFmt = formatarCnpj(cnpjLimpo);

    const { contaId, parceiroId } = await withTransaction(async (tx) => {
      const pInfo = await tx.run(
        `INSERT INTO parceiros
          (cidade_id, nome, razao_social, cnpj, situacao_cadastral, cnae_principal, cnaes_secundarios_json,
           endereco_completo, tipo_parceiro_id, email, telefone, data_assinatura, data_renovacao)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          Number(cidade?.id || 1),
          String(nome).trim(),
          razaoFinal,
          cnpjFmt,
          situacaoFinal,
          cnaeFinal,
          JSON.stringify(cnaesSecFinal),
          enderecoFinal,
          tipoRow?.id ?? null,
          emailNorm,
          telefone,
          hoje,
          renov,
        ]
      );
      const pid = pInfo.lastInsertRowid;
      const cInfo = await tx.run(
        'INSERT INTO parceiros_contas (parceiro_id, email, senha_hash) VALUES (?, ?, ?)',
        [pid, emailNorm, hash]
      );
      return { contaId: cInfo.lastInsertRowid, parceiroId: pid };
    });

    const payload: ParceiroPayload = {
      id: contaId,
      parceiro_id: parceiroId,
      nome: String(nome).trim(),
      email: emailNorm,
      escopo: 'parceiro',
    };
    const token = jwt.sign(payload, JWT_SECRET, { expiresIn: '12h' });
    res.status(201).json({ token, parceiro: payload });
  })
);

parceirosPortalRouter.post(
  '/login',
  wrap(async (req, res) => {
    const { email, senha } = req.body ?? {};
    if (!email || !senha) {
      res.status(400).json({ erro: 'Informe e-mail e senha.' });
      return;
    }
    const emailNorm = String(email).trim().toLowerCase();
    const conta = await database.get(
      `SELECT pc.*, pa.nome AS parceiro_nome, pa.cidade_id, pa.data_assinatura, pa.data_renovacao, tp.nome AS tipo_nome
       FROM parceiros_contas pc
       JOIN parceiros pa ON pa.id = pc.parceiro_id
       LEFT JOIN tipos_parceiro tp ON tp.id = pa.tipo_parceiro_id
       WHERE lower(pc.email) = ?`,
      [emailNorm]
    );
    if (!conta || !conta.ativo || !bcrypt.compareSync(String(senha), conta.senha_hash)) {
      res.status(401).json({ erro: 'E-mail ou senha incorretos.' });
      return;
    }
    const payload: ParceiroPayload = {
      id: Number(conta.id),
      parceiro_id: Number(conta.parceiro_id),
      nome: conta.parceiro_nome,
      email: conta.email,
      escopo: 'parceiro',
    };
    const token = jwt.sign(payload, JWT_SECRET, { expiresIn: '12h' });
    res.json({
      token,
      parceiro: {
        ...payload,
        tipo_nome: conta.tipo_nome || 'Cultural',
        cidade_id: Number(conta.cidade_id),
        data_assinatura: conta.data_assinatura,
        data_renovacao: conta.data_renovacao,
      },
    });
  })
);

parceirosPortalRouter.post('/upload', exigirParceiro, (req, res) => {
  upload.single('arquivo')(req, res, async (err: any) => {
    if (err) {
      if (err.code === 'LIMIT_FILE_SIZE') {
        res.status(400).json({ erro: 'O arquivo excede o limite máximo de 2 MB.' });
        return;
      }
      res.status(400).json({ erro: err.message || 'Falha no upload da arte.' });
      return;
    }
    if (!req.file) {
      res.status(400).json({ erro: 'Nenhum arquivo enviado.' });
      return;
    }
    try {
      const salvo = await salvarMidiaPermanente({
        buffer: req.file.buffer,
        originalname: req.file.originalname,
        mimetype: req.file.mimetype,
        pasta: 'parceiros',
        req,
      });
      res.json({
        url: salvo.url,
        nome_original: salvo.nome_original,
        destino: salvo.destino,
      });
    } catch (upErr: any) {
      console.error('Erro ao salvar arte de parceiro no Supabase:', upErr);
      res.status(500).json({ erro: upErr?.message || 'Erro ao gravar o arquivo no armazenamento permanente.' });
    }
  });
});

// ======================== PAINEL, REGRAS DE PERMUTA (10% DA CIDADE) E SORTEIO ========================

parceirosPortalRouter.get(
  '/resumo',
  exigirParceiro,
  wrap(async (req, res) => {
    const pid = req.parceiroUser.parceiro_id;
    const parceiro = await database.get(
      `SELECT pa.*, tp.nome AS tipo_nome, c.nome AS cidade_nome
       FROM parceiros pa
       LEFT JOIN tipos_parceiro tp ON tp.id = pa.tipo_parceiro_id
       LEFT JOIN cidades c ON c.id = pa.cidade_id
       WHERE pa.id = ?`,
      [pid]
    );
    const cidadeId = Number(parceiro.cidade_id || 1);

    const mostra =
      (await database.get("SELECT * FROM mostras WHERE cidade_id = ? AND status = 'ativa' ORDER BY id DESC LIMIT 1", [
        cidadeId,
      ])) || (await database.get('SELECT * FROM mostras WHERE cidade_id = ? ORDER BY id DESC LIMIT 1', [cidadeId]));

    const rodadas = mostra
      ? await database.all('SELECT * FROM rodadas WHERE mostra_id = ? ORDER BY numero ASC', [mostra.id])
      : [];

    const premios = await database.all(
      `SELECT pr.*, r.codigo AS rodada_codigo
       FROM premios pr LEFT JOIN rodadas r ON r.id = pr.rodada_id
       WHERE pr.parceiro_id = ? ORDER BY pr.id DESC`,
      [pid]
    );

    const campanhas = await database.all(
      `SELECT cp.*, r.codigo AS rodada_codigo, pr.nome AS premio_nome
       FROM campanhas_parceiros cp
       LEFT JOIN rodadas r ON r.id = cp.rodada_id
       LEFT JOIN premios pr ON pr.id = cp.premio_id
       WHERE cp.parceiro_id = ? ORDER BY cp.id DESC`,
      [pid]
    );

    const pontosCidade = await database.all(
      "SELECT id, categoria FROM pontos WHERE cidade_id = ? AND ativo = ? AND lower(categoria) NOT LIKE '%teste alfa%'",
      [cidadeId, boolVal(true)]
    );
    const totalPontosCidade = pontosCidade.length;

    const [pontosPorPremio, percentualMaxParceiros] = await Promise.all([
      getCfgNum('cota_pontos_por_premio_parceiro', 10),
      getCfgNum('percentual_max_parceiros_cidade', 10),
    ]);

    const limites = calcularLimitesPorCategoria(pontosCidade, percentualMaxParceiros);
    const limiteGlobalRodada = limites.totalApoioCultural;

    // Conta quantos pontos de parceiros (somando todos os parceiros da cidade) já estão ocupados em cada rodada
    const ocupacaoRows = await database.all(
      `SELECT rp.rodada_id, COUNT(*) AS total
       FROM reservas_pontos rp
       JOIN pontos p ON p.id = rp.ponto_id
       WHERE p.cidade_id = ? AND rp.origem = 'parceiro'
       GROUP BY rp.rodada_id`,
      [cidadeId]
    );
    const ocupadosGlobalPorRodada: Record<number, number> = {};
    for (const row of ocupacaoRows) {
      ocupadosGlobalPorRodada[Number(row.rodada_id)] = Number(row.total);
    }

    const cotaTotal = premios.length * pontosPorPremio;
    const pontosAlocados = campanhas.reduce((acc, c) => acc + safeJson(c.pontos_ids_json).length, 0);

    res.json({
      parceiro: { ...parceiro, id: Number(parceiro.id) },
      mostra: mostra
        ? {
            id: Number(mostra.id),
            codigo: mostra.codigo,
            titulo: mostra.titulo,
            data_inicio: rodadas[0]?.data_inicio || mostra.data_inicio || '',
            data_fim: rodadas[rodadas.length - 1]?.data_fim || mostra.data_fim || '',
          }
        : null,
      rodadas: rodadas.map((r) => ({ ...r, id: Number(r.id) })),
      cota: {
        pontos_por_premio: pontosPorPremio,
        percentual_max_parceiros: percentualMaxParceiros,
        total_pontos_cidade: totalPontosCidade,
        limite_global_rodada: limiteGlobalRodada,
        por_categoria: limites.porCategoria,
        ocupados_global_por_rodada: ocupadosGlobalPorRodada,
        cota_total: cotaTotal,
        pontos_alocados: pontosAlocados,
        saldo_disponivel: Math.max(0, cotaTotal - pontosAlocados),
      },
      premios: premios.map((p) => ({
        ...p,
        id: Number(p.id),
        pontos_alocados: safeJson(p.pontos_alocados_json),
      })),
      campanhas: campanhas.map((c) => ({ ...c, id: Number(c.id), pontos_ids: safeJson(c.pontos_ids_json) })),
    });
  })
);

// Fluxo unificado: cadastra 1 prêmio cultural + sorteia aleatoriamente os pontos livres (respeitando teto de 10% da cidade)
parceirosPortalRouter.post(
  '/premios-com-sorteio',
  exigirParceiro,
  wrap(async (req, res) => {
    const pid = req.parceiroUser.parceiro_id;
    const parceiro = await database.get('SELECT cidade_id, nome FROM parceiros WHERE id = ?', [pid]);
    const cidadeId = Number(parceiro?.cidade_id || 1);

    const {
      mostra_id,
      rodada_id,
      nome,
      descricao = '',
      percentual_troca = 70,
      custo_pontos = 300,
      estoque_total = 3,
      resgate_imediato = false,
      anuncio_titulo,
      criativo_url = '',
      cta_url = 'https://www.artdoor.com.br',
    } = req.body ?? {};

    if (!nome || !mostra_id || !rodada_id) {
      res.status(400).json({ erro: 'Informe o produto cultural, a Mostra e a Rodada.' });
      return;
    }

    const ctaLimpa = String(cta_url || '').trim();
    if (ctaLimpa && !/^https:\/\/[^\s]+$/i.test(ctaLimpa)) {
      res.status(400).json({ erro: 'O link de destino (CTA) deve começar com https://.' });
      return;
    }

    const [pontosPorPremio, percentualMaxParceiros] = await Promise.all([
      getCfgNum('cota_pontos_por_premio_parceiro', 10),
      getCfgNum('percentual_max_parceiros_cidade', 10),
    ]);

    const pontosCidadeAll = await database.all(
      "SELECT id, categoria FROM pontos WHERE cidade_id = ? AND ativo = ? AND lower(categoria) NOT LIKE '%teste alfa%'",
      [cidadeId, boolVal(true)]
    );
    const limites = calcularLimitesPorCategoria(pontosCidadeAll, percentualMaxParceiros);
    const limiteGlobalRodada = limites.totalApoioCultural;

    const ocupacaoParceirosCatRows = await database.all(
      `SELECT p.categoria, COUNT(*) AS total
       FROM reservas_pontos rp
       JOIN pontos p ON p.id = rp.ponto_id
       WHERE p.cidade_id = ? AND rp.rodada_id = ? AND rp.origem = 'parceiro'
       GROUP BY p.categoria`,
      [cidadeId, Number(rodada_id)]
    );

    let ocupadosParceirosRodada = 0;
    const ocupadosParceiroPorCat = new Map<string, number>();
    for (const row of ocupacaoParceirosCatRows) {
      const cat = normalizarCategoria(row.categoria);
      const qtd = Number(row.total || 0);
      ocupadosParceirosRodada += qtd;
      ocupadosParceiroPorCat.set(cat, qtd);
    }

    const saldoGlobalRodada = Math.max(0, limiteGlobalRodada - ocupadosParceirosRodada);
    if (saldoGlobalRodada <= 0) {
      res.status(409).json({
        erro: `Limite de permuta cultural atingido nesta rodada (${ocupadosParceirosRodada}/${limiteGlobalRodada} pontos — teto máximo de ${percentualMaxParceiros}% por categoria). Selecione outra rodada.`,
      });
      return;
    }

    const saldoApoioPorCat = new Map<string, number>();
    for (const c of limites.porCategoria) {
      const occ = ocupadosParceiroPorCat.get(c.categoria) || 0;
      saldoApoioPorCat.set(c.categoria, Math.max(0, c.limite_apoio_cultural - occ));
    }

    const qtdDesejada = Math.min(pontosPorPremio, saldoGlobalRodada);

    // Busca quaisquer pontos livres nesta rodada e sorteia respeitando o teto de 10% por categoria
    const pontosLivres = await database.all(
      `SELECT p.id, p.descricao, p.categoria, p.bairro, p.latitude, p.longitude
       FROM pontos p
       WHERE p.cidade_id = ?
         AND p.ativo = ?
         AND lower(p.categoria) NOT LIKE '%teste alfa%'
         AND NOT EXISTS (
           SELECT 1 FROM reservas_pontos rp WHERE rp.ponto_id = p.id AND rp.rodada_id = ?
         )`,
      [cidadeId, boolVal(true), Number(rodada_id)]
    );

    const sorteados = sortearPontosComLimitePorCategoria(pontosLivres, saldoApoioPorCat, qtdDesejada);

    if (sorteados.length === 0) {
      res.status(409).json({
        erro: 'Não há pontos livres dentro do limite de 10% por categoria nesta rodada.',
      });
      return;
    }
    const sorteadosIds = sorteados.map((p) => Number(p.id));
    const tituloAnuncioFinal = String(anuncio_titulo || `${parceiro?.nome || 'Parceiro'} — ${nome}`).trim();

    const custoNorm = Math.max(10, Number(custo_pontos || 300));
    const estoqueNorm = Math.max(1, Number(estoque_total || 3));

    const { premioId, campanhaId } = await withTransaction(async (tx) => {
      const pInfo = await tx.run(
        `INSERT INTO premios (mostra_id, rodada_id, parceiro_id, nome, descricao, percentual_troca, custo_pontos, estoque_total, estoque_disponivel, resgate_imediato, anuncio_url, pontos_alocados_json)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          Number(mostra_id),
          Number(rodada_id),
          pid,
          String(nome).trim(),
          descricao,
          Number(percentual_troca),
          custoNorm,
          estoqueNorm,
          estoqueNorm,
          boolVal(resgate_imediato),
          criativo_url,
          JSON.stringify(sorteadosIds),
        ]
      );
      const prId = pInfo.lastInsertRowid;

      const cInfo = await tx.run(
        `INSERT INTO campanhas_parceiros
          (parceiro_id, premio_id, cidade_id, mostra_id, rodada_id, pontos_ids_json, anuncio_titulo, criativo_url, cta_url, status_criativo)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'pendente_aprovacao')`,
        [
          pid,
          prId,
          cidadeId,
          Number(mostra_id),
          Number(rodada_id),
          JSON.stringify(sorteadosIds),
          tituloAnuncioFinal,
          criativo_url,
          ctaLimpa || 'https://www.artdoor.com.br',
        ]
      );
      const campId = cInfo.lastInsertRowid;

      for (const pontoId of sorteadosIds) {
        await tx.run(
          `INSERT INTO reservas_pontos (ponto_id, rodada_id, origem, entidade_id, status, anuncio_url)
           VALUES (?, ?, 'parceiro', ?, 'confirmado', ?)`,
          [pontoId, Number(rodada_id), campId, criativo_url || '']
        );
      }

      return { premioId: prId, campanhaId: campId };
    });

    res.status(201).json({
      premio: await database.get('SELECT * FROM premios WHERE id = ?', [premioId]),
      campanha: await database.get('SELECT * FROM campanhas_parceiros WHERE id = ?', [campanhaId]),
      pontos_sorteados: sorteados.map((p) => ({
        id: Number(p.id),
        descricao: p.descricao,
        categoria: p.categoria,
        bairro: p.bairro || '',
        latitude: Number(p.latitude),
        longitude: Number(p.longitude),
      })),
      pontos_sorteados_ids: sorteadosIds,
      qtd_sorteada: sorteadosIds.length,
      pontos_por_premio: pontosPorPremio,
      percentual_max_parceiros: percentualMaxParceiros,
      limite_global_rodada: limiteGlobalRodada,
      ocupados_global_apos: ocupadosParceirosRodada + sorteadosIds.length,
    });
  })
);

// Mantém rota legada caso chamada separadamente
parceirosPortalRouter.post(
  '/premios',
  exigirParceiro,
  wrap(async (req, res) => {
    const pid = req.parceiroUser.parceiro_id;
    const { mostra_id, rodada_id = null, nome, descricao = '', percentual_troca = 70 } = req.body ?? {};
    if (!nome || !mostra_id) {
      res.status(400).json({ erro: 'Nome do produto cultural e Mostra são obrigatórios.' });
      return;
    }
    const info = await database.run(
      `INSERT INTO premios (mostra_id, rodada_id, parceiro_id, nome, descricao, percentual_troca, pontos_alocados_json)
       VALUES (?, ?, ?, ?, ?, ?, '[]')`,
      [Number(mostra_id), rodada_id ? Number(rodada_id) : null, pid, String(nome).trim(), descricao, Number(percentual_troca)]
    );
    res.status(201).json(await database.get('SELECT * FROM premios WHERE id = ?', [info.lastInsertRowid]));
  })
);

// Mapa de pontos da cidade na rodada (para visualização dos pontos sorteados na permuta)
parceirosPortalRouter.get(
  '/mapa-disponibilidade',
  exigirParceiro,
  wrap(async (req, res) => {
    const pid = req.parceiroUser.parceiro_id;
    const parceiro = await database.get('SELECT cidade_id FROM parceiros WHERE id = ?', [pid]);
    const cidadeId = Number(parceiro?.cidade_id || 1);
    const rodadaId = Number(req.query.rodada_id || 0);

    const ocupadosMap = new Map<number, string>();
    if (rodadaId > 0) {
      const reservas = await database.all('SELECT ponto_id, status FROM reservas_pontos WHERE rodada_id = ?', [rodadaId]);
      for (const r of reservas) {
        ocupadosMap.set(Number(r.ponto_id), r.status === 'reservado' ? 'reservado' : 'indisponivel');
      }
    }

    const pontos = await database.all(
      `SELECT id, descricao, categoria, bairro, latitude, longitude, raio_metros
       FROM pontos
       WHERE cidade_id = ? AND ativo = ? AND lower(categoria) NOT LIKE '%teste alfa%'
       ORDER BY id ASC LIMIT 2500`,
      [cidadeId, boolVal(true)]
    );

    res.json({
      pontos: pontos.map((p) => {
        const id = Number(p.id);
        return {
          ...p,
          id,
          latitude: Number(p.latitude),
          longitude: Number(p.longitude),
          disponibilidade: ocupadosMap.get(id) || 'disponivel',
        };
      }),
    });
  })
);

// ======================== VALIDADOR / BAIXA DE VOUCHERS (BILHETERIA / BALCÃO) ========================

parceirosPortalRouter.get(
  '/vouchers',
  exigirParceiro,
  wrap(async (req, res) => {
    const pid = req.parceiroUser.parceiro_id;
    const rows = await database.all(
      `SELECT rp.*, pr.nome AS premio_nome, j.nome AS jogador_nome
       FROM resgates_premios rp
       JOIN premios pr ON pr.id = rp.premio_id
       JOIN jogadores j ON j.id = rp.jogador_id
       WHERE pr.parceiro_id = ?
       ORDER BY rp.id DESC`,
      [pid]
    );
    res.json(
      rows.map((r) => ({
        id: Number(r.id),
        codigo_voucher: r.codigo_voucher,
        premio_nome: r.premio_nome,
        ganhador_mascarado: mascararNome(r.jogador_nome),
        status: r.status,
        criado_em: r.criado_em,
      }))
    );
  })
);

parceirosPortalRouter.post(
  '/vouchers/validar',
  exigirParceiro,
  wrap(async (req, res) => {
    const pid = req.parceiroUser.parceiro_id;
    const codigo = String(req.body?.codigo || '').trim().toUpperCase();
    if (!codigo) {
      res.status(400).json({ erro: 'Informe ou escaneie o código do voucher (ex.: ART-897539).' });
      return;
    }

    const voucher = await database.get(
      `SELECT rp.*, pr.nome AS premio_nome, pr.parceiro_id, j.nome AS jogador_nome
       FROM resgates_premios rp
       JOIN premios pr ON pr.id = rp.premio_id
       JOIN jogadores j ON j.id = rp.jogador_id
       WHERE upper(rp.codigo_voucher) = ?`,
      [codigo]
    );

    if (!voucher) {
      res.status(404).json({ erro: `Voucher "${codigo}" não encontrado no sistema.` });
      return;
    }
    if (Number(voucher.parceiro_id) !== pid) {
      res.status(403).json({ erro: 'Este voucher pertence a outro parceiro cultural.' });
      return;
    }
    if (voucher.status === 'UTILIZADO') {
      res.status(409).json({
        erro: `Voucher "${codigo}" JÁ FOI UTILIZADO anteriormente! Uso duplicado bloqueado.`,
      });
      return;
    }

    await database.run("UPDATE resgates_premios SET status = 'UTILIZADO' WHERE id = ?", [voucher.id]);
    res.json({
      ok: true,
      codigo_voucher: voucher.codigo_voucher,
      premio_nome: voucher.premio_nome,
      ganhador_mascarado: mascararNome(voucher.jogador_nome),
      status: 'UTILIZADO',
      mensagem: 'Voucher validado e baixado com sucesso na bilheteria!',
    });
  })
);
