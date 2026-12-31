import { Router } from 'express';
import bcrypt from 'bcryptjs';
import crypto from 'node:crypto';
import jwt from 'jsonwebtoken';
import multer from 'multer';
import { database, isPostgres, withTransaction } from '../database.js';
import { JWT_SECRET } from '../middleware/auth.js';
import { consultarCnpjReceita, formatarCnpj, limparCnpj, validarCnpj } from '../utils/cnpj.js';
import { salvarMidiaPermanente } from '../utils/storage.js';
import { calcularLimitesPorCategoria, normalizarCategoria } from '../utils/cotaCultural.js';
import { construirPerfisAnonimosPontos } from './formularios.js';

export const anunciantesRouter = Router();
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

interface ContaPayload {
  id: number;
  tipo: 'agencia' | 'anunciante_direto';
  nome_fantasia: string;
  email: string;
  escopo: 'anunciante';
}

function exigirAnunciante(req: any, res: any, next: any) {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) {
    res.status(401).json({ erro: 'Faça login no Portal do Anunciante.' });
    return;
  }
  try {
    const decoded = jwt.verify(header.slice(7), JWT_SECRET) as ContaPayload;
    if (decoded.escopo !== 'anunciante') {
      res.status(403).json({ erro: 'Token inválido para o Portal do Anunciante.' });
      return;
    }
    req.conta = decoded;
    next();
  } catch {
    res.status(401).json({ erro: 'Sessão expirada. Entre novamente.' });
  }
}

const wrap =
  (fn: (req: any, res: any) => Promise<any>) => (req: any, res: any) =>
    Promise.resolve(fn(req, res)).catch((err) => {
      console.error('Erro rota anunciantes:', err);
      res.status(500).json({ erro: err?.message || 'Erro interno.' });
    });

async function getCfgNum(chave: string, padrao: number): Promise<number> {
  const r = await database.get('SELECT valor FROM configuracoes_sistema WHERE chave = ?', [chave]);
  const n = Number(r?.valor);
  return Number.isFinite(n) ? n : padrao;
}

function safeJson(raw: string): any[] {
  try {
    const p = JSON.parse(raw || '[]');
    return Array.isArray(p) ? p : [];
  } catch {
    return [];
  }
}

function addDaysIso(isoDate: string, days: number): string {
  const base = new Date(`${isoDate.slice(0, 10)}T12:00:00Z`);
  base.setUTCDate(base.getUTCDate() + days);
  return base.toISOString().slice(0, 10);
}

const MESES_SIGLA = ['JAN', 'FEV', 'MAR', 'ABR', 'MAI', 'JUN', 'JUL', 'AGO', 'SET', 'OUT', 'NOV', 'DEZ'];

function mesAnoSigla(isoDate: string): string {
  const d = new Date(`${isoDate.slice(0, 10)}T12:00:00Z`);
  const mes = MESES_SIGLA[d.getUTCMonth()] || 'JAN';
  const ano = String(d.getUTCFullYear()).slice(-2);
  return `${mes}${ano}`;
}

async function garantirProximaMostra(cidade: any, mostraAtual: any, rodadasAtuais: any[]) {
  // Verifica se já existe uma próxima Mostra cadastrada (planejada ou posterior à atual)
  const existente = await database.get(
    `SELECT * FROM mostras
     WHERE cidade_id = ? AND id <> ? AND (status = 'planejada' OR data_inicio > ?)
     ORDER BY data_inicio ASC, id ASC LIMIT 1`,
    [Number(cidade.id), Number(mostraAtual.id), String(mostraAtual.data_inicio || '')]
  );

  if (existente) {
    const rodadasExist = await database.all('SELECT * FROM rodadas WHERE mostra_id = ? ORDER BY numero ASC', [existente.id]);
    return { mostra: existente, rodadas: rodadasExist };
  }

  // Cria automaticamente a próxima Mostra planejada (13 rodadas consecutivas) quando a atual entra na última rodada
  const ultimaDataFim =
    rodadasAtuais[rodadasAtuais.length - 1]?.data_fim ||
    mostraAtual.data_fim ||
    new Date().toISOString().slice(0, 10);
  const inicioProxima = addDaysIso(ultimaDataFim, 1);
  const fimProxima = addDaysIso(inicioProxima, 13 * 7 - 1);

  const prefixoCidade = String(cidade.codigo || cidade.nome?.slice(0, 3) || 'ART').toUpperCase();
  const totalMostras = Number(
    (await database.get('SELECT COUNT(*) AS n FROM mostras WHERE cidade_id = ?', [Number(cidade.id)]))?.n || 1
  );
  const seq = String(totalMostras + 1).padStart(2, '0');
  const tagIni = mesAnoSigla(inicioProxima);
  const tagFim = mesAnoSigla(fimProxima);
  const codigo = `${prefixoCidade} ${seq} ${tagIni} - ${tagFim}`;
  const titulo = `Mostra ${seq} — ${cidade.nome} (${tagIni} a ${tagFim})`;

  const novaMostraId = await withTransaction(async (tx) => {
    const mInfo = await tx.run(
      `INSERT INTO mostras (cidade_id, codigo, titulo, data_inicio, data_fim, status)
       VALUES (?, ?, ?, ?, ?, 'planejada')`,
      [Number(cidade.id), codigo, titulo, inicioProxima, fimProxima]
    );
    const mid = mInfo.lastInsertRowid;
    for (let i = 1; i <= 13; i++) {
      const rIni = addDaysIso(inicioProxima, (i - 1) * 7);
      const rFim = addDaysIso(rIni, 6);
      const rCod = `${String(i).padStart(2, '0')}-13/${tagIni}`;
      await tx.run(
        `INSERT INTO rodadas (mostra_id, numero, codigo, data_inicio, data_fim)
         VALUES (?, ?, ?, ?, ?)`,
        [mid, i, rCod, rIni, rFim]
      );
    }
    return mid;
  });

  const mostraCriada = await database.get('SELECT * FROM mostras WHERE id = ?', [novaMostraId]);
  const rodadasCriadas = await database.all('SELECT * FROM rodadas WHERE mostra_id = ? ORDER BY numero ASC', [novaMostraId]);
  return { mostra: mostraCriada, rodadas: rodadasCriadas };
}

function resumirMostra(m: any, rodadas: any[], ehProxima: boolean) {
  const dataInicio = rodadas[0]?.data_inicio || m.data_inicio || '';
  const dataFim = rodadas[rodadas.length - 1]?.data_fim || m.data_fim || '';
  return {
    id: Number(m.id),
    codigo: m.codigo,
    titulo: m.titulo,
    status: m.status,
    data_inicio: dataInicio,
    data_fim: dataFim,
    total_rodadas: rodadas.length,
    eh_proxima: ehProxima,
    rodadas: rodadas.map((r) => ({
      ...r,
      id: Number(r.id),
      mostra_id: Number(r.mostra_id),
      numero: Number(r.numero),
    })),
  };
}

// ======================== AUTH ========================

anunciantesRouter.post(
  '/cadastro',
  wrap(async (req, res) => {
    const {
      tipo = 'anunciante_direto',
      razao_social,
      nome_fantasia,
      cnpj = '',
      situacao_cadastral = '',
      cnae_principal = '',
      cnaes_secundarios = [],
      endereco_completo = '',
      cep = '',
      municipio = '',
      uf = '',
      email,
      senha,
      telefone = '',
      responsavel = '',
    } = req.body ?? {};

    if (!razao_social || !email || !senha || !cnpj) {
      res.status(400).json({ erro: 'CNPJ, razão social, e-mail e senha são obrigatórios.' });
      return;
    }

    const cnpjLimpo = limparCnpj(cnpj);
    if (!validarCnpj(cnpjLimpo)) {
      res.status(400).json({ erro: 'CNPJ inválido. Verifique os 14 dígitos informados.' });
      return;
    }

    // Valida situação cadastral (bloqueia CNPJs não-ativos!)
    let situacaoFinal = String(situacao_cadastral || '').toUpperCase().trim();
    let cnaeFinal = String(cnae_principal || '').trim();
    let cnaesSecFinal = Array.isArray(cnaes_secundarios) ? cnaes_secundarios : [];
    let enderecoFinal = String(endereco_completo || '').trim();
    let cepFinal = String(cep || '').trim();
    let municipioFinal = String(municipio || '').trim();
    let ufFinal = String(uf || '').trim();

    if (!situacaoFinal) {
      try {
        const receita = await consultarCnpjReceita(cnpjLimpo);
        situacaoFinal = receita.situacao_cadastral;
        if (!cnaeFinal && receita.cnae_principal.codigo) {
          cnaeFinal = `${receita.cnae_principal.codigo} - ${receita.cnae_principal.descricao}`;
        }
        if (cnaesSecFinal.length === 0) cnaesSecFinal = receita.cnaes_secundarios;
        if (!enderecoFinal) enderecoFinal = receita.endereco.completo;
        if (!cepFinal) cepFinal = receita.endereco.cep;
        if (!municipioFinal) municipioFinal = receita.endereco.municipio;
        if (!ufFinal) ufFinal = receita.endereco.uf;
      } catch {
        res.status(400).json({
          erro: 'Clique em "Buscar CNPJ" antes de concluir o cadastro para validarmos a situação ativa na Receita Federal.',
        });
        return;
      }
    }

    if (situacaoFinal !== 'ATIVA') {
      res.status(400).json({
        erro: `Cadastro bloqueado: o CNPJ informado está com situação cadastral "${situacaoFinal}" na Receita Federal. Apenas empresas com CNPJ ATIVO podem se cadastrar no ArtDoor.`,
      });
      return;
    }

    const emailNorm = String(email).trim().toLowerCase();
    const exists = await database.get('SELECT id FROM anunciantes_contas WHERE lower(email) = ?', [emailNorm]);
    if (exists) {
      res.status(409).json({ erro: 'Já existe uma conta cadastrada com este e-mail.' });
      return;
    }
    const hash = bcrypt.hashSync(String(senha), 10);
    const tipoNorm = tipo === 'agencia' ? 'agencia' : 'anunciante_direto';
    const fantasia = String(nome_fantasia || razao_social).trim();
    const cnpjFmt = formatarCnpj(cnpjLimpo);

    const info = await database.run(
      `INSERT INTO anunciantes_contas
        (tipo, razao_social, nome_fantasia, cnpj, situacao_cadastral, cnae_principal, cnaes_secundarios_json,
         endereco_completo, cep, municipio, uf, email, senha_hash, telefone, responsavel)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        tipoNorm,
        String(razao_social).trim(),
        fantasia,
        cnpjFmt,
        situacaoFinal,
        cnaeFinal,
        JSON.stringify(cnaesSecFinal),
        enderecoFinal,
        cepFinal,
        municipioFinal,
        ufFinal,
        emailNorm,
        hash,
        telefone,
        responsavel,
      ]
    );
    const payload: ContaPayload = {
      id: info.lastInsertRowid,
      tipo: tipoNorm,
      nome_fantasia: fantasia,
      email: emailNorm,
      escopo: 'anunciante',
    };
    const token = jwt.sign(payload, JWT_SECRET, { expiresIn: '12h' });
    res.status(201).json({
      token,
      conta: {
        ...payload,
        razao_social: String(razao_social).trim(),
        cnpj: cnpjFmt,
        situacao_cadastral: situacaoFinal,
        cnae_principal: cnaeFinal,
        endereco_completo: enderecoFinal,
      },
    });
  })
);

anunciantesRouter.post(
  '/login',
  wrap(async (req, res) => {
    const { email, senha } = req.body ?? {};
    if (!email || !senha) {
      res.status(400).json({ erro: 'Informe e-mail e senha.' });
      return;
    }
    const emailNorm = String(email).trim().toLowerCase();
    const conta = await database.get('SELECT * FROM anunciantes_contas WHERE lower(email) = ?', [emailNorm]);
    if (!conta || !conta.ativo || !bcrypt.compareSync(String(senha), conta.senha_hash)) {
      res.status(401).json({ erro: 'E-mail ou senha incorretos.' });
      return;
    }
    const payload: ContaPayload = {
      id: Number(conta.id),
      tipo: conta.tipo,
      nome_fantasia: conta.nome_fantasia,
      email: conta.email,
      escopo: 'anunciante',
    };
    const token = jwt.sign(payload, JWT_SECRET, { expiresIn: '12h' });
    res.json({
      token,
      conta: {
        ...payload,
        razao_social: conta.razao_social,
        cnpj: conta.cnpj,
        situacao_cadastral: conta.situacao_cadastral || 'ATIVA',
        cnae_principal: conta.cnae_principal || '',
        endereco_completo: conta.endereco_completo || '',
        responsavel: conta.responsavel,
      },
    });
  })
);

anunciantesRouter.get(
  '/me',
  exigirAnunciante,
  wrap(async (req, res) => {
    const conta = await database.get(
      `SELECT id, tipo, razao_social, nome_fantasia, cnpj, situacao_cadastral, cnae_principal, endereco_completo,
              cep, municipio, uf, email, telefone, responsavel, criado_em
       FROM anunciantes_contas WHERE id = ?`,
      [req.conta.id]
    );
    res.json({ conta });
  })
);

anunciantesRouter.post('/upload', exigirAnunciante, (req, res) => {
  upload.single('arquivo')(req, res, async (err: any) => {
    if (err) {
      if (err.code === 'LIMIT_FILE_SIZE') {
        res.status(400).json({ erro: 'O arquivo excede o tamanho máximo permitido de 2 MB.' });
        return;
      }
      res.status(400).json({ erro: err.message || 'Falha no upload do criativo.' });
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
        pasta: 'anuncios',
        req,
      });
      res.json({
        url: salvo.url,
        nome_original: salvo.nome_original,
        tamanho_bytes: salvo.tamanho,
        mimetype: salvo.mimetype,
        destino: salvo.destino,
      });
    } catch (upErr: any) {
      console.error('Erro ao salvar criativo no Supabase:', upErr);
      res.status(500).json({ erro: upErr?.message || 'Erro ao gravar o criativo no armazenamento permanente.' });
    }
  });
});

// ======================== CLIENTES / MARCAS (AGÊNCIAS) ========================

anunciantesRouter.get(
  '/clientes',
  exigirAnunciante,
  wrap(async (req, res) => {
    const rows = await database.all('SELECT * FROM anunciantes_clientes WHERE conta_id = ? ORDER BY nome_marca ASC', [
      req.conta.id,
    ]);
    res.json(rows.map((r) => ({ ...r, id: Number(r.id) })));
  })
);

anunciantesRouter.post(
  '/clientes',
  exigirAnunciante,
  wrap(async (req, res) => {
    const {
      nome_marca,
      razao_social = '',
      cnpj = '',
      situacao_cadastral = 'ATIVA',
      cnae_principal = '',
      endereco_completo = '',
      segmento = '',
    } = req.body ?? {};
    if (!nome_marca) {
      res.status(400).json({ erro: 'Informe o nome da marca/cliente.' });
      return;
    }
    let cnpjFmt = cnpj;
    if (cnpj && limparCnpj(cnpj).length > 0) {
      if (!validarCnpj(cnpj)) {
        res.status(400).json({ erro: 'CNPJ do cliente inválido. Verifique os 14 dígitos.' });
        return;
      }
      cnpjFmt = formatarCnpj(cnpj);
      const sit = String(situacao_cadastral || 'ATIVA').toUpperCase().trim();
      if (sit !== 'ATIVA') {
        res.status(400).json({
          erro: `Cadastro de cliente bloqueado: o CNPJ está com situação "${sit}" na Receita Federal. Apenas empresas ATIVAS são aceitas.`,
        });
        return;
      }
    }
    const info = await database.run(
      `INSERT INTO anunciantes_clientes (conta_id, nome_marca, razao_social, cnpj, situacao_cadastral, cnae_principal, endereco_completo, segmento)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        req.conta.id,
        String(nome_marca).trim(),
        String(razao_social).trim(),
        cnpjFmt,
        String(situacao_cadastral || 'ATIVA').toUpperCase().trim(),
        String(cnae_principal).trim(),
        String(endereco_completo).trim(),
        segmento,
      ]
    );
    res.status(201).json(await database.get('SELECT * FROM anunciantes_clientes WHERE id = ?', [info.lastInsertRowid]));
  })
);

// ======================== MAPA DE DISPONIBILIDADE & REGRAS COMERCIAIS ========================

anunciantesRouter.get(
  '/mapa-disponibilidade',
  exigirAnunciante,
  wrap(async (req, res) => {
    const cidades = await database.all('SELECT id, nome, codigo FROM cidades ORDER BY nome ASC');
    const cidadeId = Number(req.query.cidade_id || cidades[0]?.id || 1);
    const cidadeAtual = cidades.find((c) => Number(c.id) === cidadeId) || cidades[0];

    const mostraAtiva =
      (await database.get("SELECT * FROM mostras WHERE cidade_id = ? AND status = 'ativa' ORDER BY id DESC LIMIT 1", [cidadeId])) ||
      (await database.get('SELECT * FROM mostras WHERE cidade_id = ? ORDER BY id DESC LIMIT 1', [cidadeId]));

    const rodadasAtuais = mostraAtiva
      ? await database.all('SELECT * FROM rodadas WHERE mostra_id = ? ORDER BY numero ASC', [mostraAtiva.id])
      : [];

    const rodadaIdsQuery = String(req.query.rodada_ids || '')
      .split(',')
      .map(Number)
      .filter((n) => Number.isFinite(n) && n > 0);

    const hojeIso = new Date().toISOString().slice(0, 10);
    const ultimaRodadaAtual = rodadasAtuais[rodadasAtuais.length - 1];
    const emUltimaRodada = Boolean(
      ultimaRodadaAtual &&
        (hojeIso >= String(ultimaRodadaAtual.data_inicio || '') || rodadaIdsQuery.includes(Number(ultimaRodadaAtual.id)))
    );

    const mostrasDisponiveis: any[] = [];
    if (mostraAtiva) {
      mostrasDisponiveis.push(resumirMostra(mostraAtiva, rodadasAtuais, false));
    }

    // Verifica se já existe próxima Mostra planejada ou se estamos na última rodada da Mostra atual
    let proximaMostraObj: any = null;
    if (mostraAtiva && cidadeAtual) {
      const proximaExistente = await database.get(
        `SELECT * FROM mostras
         WHERE cidade_id = ? AND id <> ? AND (status = 'planejada' OR data_inicio > ?)
         ORDER BY data_inicio ASC, id ASC LIMIT 1`,
        [cidadeId, Number(mostraAtiva.id), String(mostraAtiva.data_inicio || '')]
      );
      if (proximaExistente || emUltimaRodada) {
        const prox = await garantirProximaMostra(cidadeAtual, mostraAtiva, rodadasAtuais);
        if (prox.mostra) {
          proximaMostraObj = resumirMostra(prox.mostra, prox.rodadas, true);
          mostrasDisponiveis.push(proximaMostraObj);
        }
      }
    }

    const mostraIdQuery = Number(req.query.mostra_id || 0);
    const mostraSelecionada =
      mostrasDisponiveis.find((m) => m.id === mostraIdQuery) || mostrasDisponiveis[0] || null;

    const rodadasAlvo =
      rodadaIdsQuery.length > 0
        ? rodadaIdsQuery
        : mostraSelecionada?.rodadas?.[0]
        ? [Number(mostraSelecionada.rodadas[0].id)]
        : [];

    // Busca reservas existentes nessas rodadas (anunciantes e parceiros)
    const ocupadosMap = new Map<number, string>(); // ponto_id -> 'reservado' | 'indisponivel'
    const ocupadosComercialPorRodadaCat = new Map<number, Map<string, number>>();
    if (rodadasAlvo.length > 0) {
      const ph = rodadasAlvo.map(() => '?').join(',');
      const reservas = await database.all(
        `SELECT rp.ponto_id, rp.rodada_id, rp.origem, rp.status, p.categoria
         FROM reservas_pontos rp
         JOIN pontos p ON p.id = rp.ponto_id
         WHERE rp.rodada_id IN (${ph})`,
        rodadasAlvo
      );
      for (const r of reservas) {
        const pid = Number(r.ponto_id);
        const st = r.status === 'reservado' ? 'reservado' : 'indisponivel';
        if (ocupadosMap.get(pid) !== 'indisponivel') {
          ocupadosMap.set(pid, st);
        }
        if (String(r.origem || '') === 'anunciante') {
          const rid = Number(r.rodada_id);
          const cat = normalizarCategoria(r.categoria);
          if (!ocupadosComercialPorRodadaCat.has(rid)) {
            ocupadosComercialPorRodadaCat.set(rid, new Map());
          }
          const m = ocupadosComercialPorRodadaCat.get(rid)!;
          m.set(cat, (m.get(cat) || 0) + 1);
        }
      }
    }

    const pontos = await database.all(
      `SELECT id, descricao, categoria, bairro, latitude, longitude, raio_metros, valor_reais
       FROM pontos
       WHERE cidade_id = ? AND ativo = ? AND lower(categoria) NOT LIKE '%teste alfa%'
       ORDER BY id ASC LIMIT 2500`,
      [cidadeId, boolVal(true)]
    );

    const [valorPadrao, minPontos, minRodadas, descontoMostra, percentualCultural] = await Promise.all([
      getCfgNum('valor_padrao_ponto', 50),
      getCfgNum('min_pontos_contratacao', 10),
      getCfgNum('min_rodadas_contratacao', 1),
      getCfgNum('desconto_mostra_completa', 20),
      getCfgNum('percentual_max_parceiros_cidade', 10),
    ]);

    // Cota dinâmica por categoria: anunciantes podem escolher QUAISQUER pontos livres até o limite de 90% da categoria
    const limites = calcularLimitesPorCategoria(pontos, percentualCultural);
    const saldoComercialPorCat = new Map<string, number>();
    const ocupadosComercialPorCat = new Map<string, number>();

    for (const c of limites.porCategoria) {
      let maxOcupado = 0;
      for (const rid of rodadasAlvo) {
        const occ = ocupadosComercialPorRodadaCat.get(rid)?.get(c.categoria) || 0;
        if (occ > maxOcupado) maxOcupado = occ;
      }
      ocupadosComercialPorCat.set(c.categoria, maxOcupado);
      saldoComercialPorCat.set(c.categoria, Math.max(0, c.limite_comercial - maxOcupado));
    }

    // Perfis anônimos de audiência por Ponto de Arte (k-anonimato LGPD: apenas pontos com >= 5 respostas)
    const perfisPontos = await construirPerfisAnonimosPontos(cidadeId, 5);

    const pontosMapeados = pontos.map((p) => {
      const pid = Number(p.id);
      const cat = normalizarCategoria(p.categoria);
      const ocupadoFisico = ocupadosMap.get(pid);
      const saldoCat = saldoComercialPorCat.get(cat) ?? 0;
      const disp = ocupadoFisico ? ocupadoFisico : saldoCat <= 0 ? 'cota_esgotada' : 'disponivel';
      return {
        id: pid,
        descricao: p.descricao,
        categoria: p.categoria,
        bairro: p.bairro || '',
        latitude: Number(p.latitude),
        longitude: Number(p.longitude),
        raio_metros: Number(p.raio_metros || 50),
        valor_reais: Number(p.valor_reais || valorPadrao),
        disponibilidade: disp,
        perfil_audiencia: perfisPontos.get(pid) || null,
      };
    });

    const categorias = limites.porCategoria.map((c) => {
      const ocupados = ocupadosComercialPorCat.get(c.categoria) || 0;
      const saldo = saldoComercialPorCat.get(c.categoria) || 0;
      return {
        categoria: c.categoria,
        total: c.total,
        limite_apoio_cultural: c.limite_apoio_cultural,
        limite_comercial: c.limite_comercial,
        ocupados_comercial: ocupados,
        saldo_comercial: saldo,
        esgotada: saldo <= 0,
      };
    });

    res.json({
      cidades: cidades.map((c) => ({ ...c, id: Number(c.id) })),
      cidade_id: cidadeId,
      em_ultima_rodada: emUltimaRodada,
      mostra: mostraSelecionada,
      proxima_mostra: proximaMostraObj,
      mostras_disponiveis: mostrasDisponiveis,
      rodadas: mostraSelecionada?.rodadas || [],
      regras_comerciais: {
        valor_padrao_ponto: valorPadrao,
        min_pontos_contratacao: minPontos,
        min_rodadas_contratacao: minRodadas,
        desconto_mostra_completa: descontoMostra,
      },
      reserva_cultural: {
        percentual_por_categoria: percentualCultural,
        percentual_max_comercial: Math.max(0, 100 - percentualCultural),
        total_apoio_cultural: limites.totalApoioCultural,
        total_comercial: limites.totalComercial,
      },
      categorias,
      pontos: pontosMapeados,
    });
  })
);

// ======================== CAMPANHAS, BOLEPIX E NFS-E AUTOMÁTICA ========================

anunciantesRouter.get(
  '/campanhas',
  exigirAnunciante,
  wrap(async (req, res) => {
    const rows = await database.all(
      `SELECT ca.*, cl.nome_marca AS cliente_nome, ci.nome AS cidade_nome, m.codigo AS mostra_codigo,
              m.data_inicio AS mostra_data_inicio, m.data_fim AS mostra_data_fim
       FROM campanhas_anunciantes ca
       LEFT JOIN anunciantes_clientes cl ON cl.id = ca.cliente_id
       LEFT JOIN cidades ci ON ci.id = ca.cidade_id
       LEFT JOIN mostras m ON m.id = ca.mostra_id
       WHERE ca.conta_id = ?
       ORDER BY ca.id DESC`,
      [req.conta.id]
    );
    res.json(
      rows.map((r) => ({
        ...r,
        id: Number(r.id),
        pontos_ids: safeJson(r.pontos_ids_json),
        rodadas_ids: safeJson(r.rodadas_ids_json),
      }))
    );
  })
);

anunciantesRouter.post(
  '/campanhas',
  exigirAnunciante,
  wrap(async (req, res) => {
    const {
      cidade_id,
      mostra_id,
      cliente_id = null,
      titulo,
      tipo_periodo = 'rodadas',
      rodadas_ids = [],
      pontos_ids = [],
      anuncio_titulo,
      criativo_url = '',
      cta_url = 'https://www.artdoor.com.br',
    } = req.body ?? {};

    const minPontos = await getCfgNum('min_pontos_contratacao', 10);
    const minRodadas = await getCfgNum('min_rodadas_contratacao', 1);
    const valorUnitario = await getCfgNum('valor_padrao_ponto', 50);
    const descontoMostra = await getCfgNum('desconto_mostra_completa', 20);

    const pts = Array.from(new Set((Array.isArray(pontos_ids) ? pontos_ids : []).map(Number).filter((n) => n > 0)));
    if (pts.length < minPontos) {
      res.status(400).json({ erro: `A contratação exige no mínimo ${minPontos} pontos de arte (selecionados: ${pts.length}).` });
      return;
    }

    let rds: number[] = [];
    if (tipo_periodo === 'mostra_completa') {
      const todasRod = await database.all('SELECT id FROM rodadas WHERE mostra_id = ? ORDER BY numero ASC', [Number(mostra_id)]);
      rds = todasRod.map((r) => Number(r.id));
    } else {
      rds = Array.from(new Set((Array.isArray(rodadas_ids) ? rodadas_ids : []).map(Number).filter((n) => n > 0)));
      if (rds.length < minRodadas) {
        res.status(400).json({ erro: `Selecione no mínimo ${minRodadas} rodada(s).` });
        return;
      }
    }

    if (!titulo || !anuncio_titulo) {
      res.status(400).json({ erro: 'Informe o nome da campanha e o título/chamada do anúncio.' });
      return;
    }

    const ctaLimpa = String(cta_url || '').trim();
    if (ctaLimpa && !/^https:\/\/[^\s]+$/i.test(ctaLimpa)) {
      res.status(400).json({ erro: 'O link de destino (CTA) deve ser uma URL segura começando com https://.' });
      return;
    }

    // Verifica concorrência (nenhum ponto pode já estar reservado/indisponível nessas rodadas)
    const phPts = pts.map(() => '?').join(',');
    const phRds = rds.map(() => '?').join(',');
    const conflitos = await database.all(
      `SELECT ponto_id FROM reservas_pontos WHERE ponto_id IN (${phPts}) AND rodada_id IN (${phRds})`,
      [...pts, ...rds]
    );
    if (conflitos.length > 0) {
      res.status(409).json({
        erro: `${conflitos.length} ponto(s) selecionado(s) já estão reservados ou ocupados em alguma das rodadas escolhidas.`,
      });
      return;
    }

    // Valida o teto dinâmico de 90% por categoria em cada rodada (garantindo os 10% livres para Apoio Cultural)
    const percentualCultural = await getCfgNum('percentual_max_parceiros_cidade', 10);
    const pontosCidade = await database.all(
      `SELECT id, categoria FROM pontos
       WHERE cidade_id = ? AND ativo = ? AND lower(categoria) NOT LIKE '%teste alfa%'`,
      [Number(cidade_id), boolVal(true)]
    );
    const limites = calcularLimitesPorCategoria(pontosCidade, percentualCultural);
    const catPorPontoId = new Map(pontosCidade.map((p) => [Number(p.id), normalizarCategoria(p.categoria)]));

    const novosPorCat = new Map<string, number>();
    for (const pid of pts) {
      const cat = catPorPontoId.get(pid);
      if (cat) novosPorCat.set(cat, (novosPorCat.get(cat) || 0) + 1);
    }

    const reservasComerciaisExist = await database.all(
      `SELECT rp.rodada_id, p.categoria, COUNT(*) AS total
       FROM reservas_pontos rp
       JOIN pontos p ON p.id = rp.ponto_id
       WHERE rp.rodada_id IN (${phRds}) AND rp.origem = 'anunciante' AND p.cidade_id = ?
       GROUP BY rp.rodada_id, p.categoria`,
      [...rds, Number(cidade_id)]
    );

    const maxOcupadoPorCat = new Map<string, number>();
    for (const row of reservasComerciaisExist) {
      const cat = normalizarCategoria(row.categoria);
      const qtd = Number(row.total || 0);
      if (qtd > (maxOcupadoPorCat.get(cat) || 0)) {
        maxOcupadoPorCat.set(cat, qtd);
      }
    }

    for (const [cat, qtdNova] of novosPorCat.entries()) {
      const info = limites.mapa.get(cat);
      if (!info) continue;
      const jaOcupado = maxOcupadoPorCat.get(cat) || 0;
      const saldoRestante = Math.max(0, info.limite_comercial - jaOcupado);
      if (qtdNova > saldoRestante) {
        res.status(409).json({
          erro:
            saldoRestante <= 0
              ? `Não há mais pontos disponíveis nessa área ("${cat}").`
              : `Não há mais pontos disponíveis nessa área ("${cat}"): você selecionou ${qtdNova}, mas restam apenas ${saldoRestante} ponto(s) dentro do limite de ${100 - percentualCultural}% da categoria.`,
        });
        return;
      }
    }

    const ehMostraCompleta = tipo_periodo === 'mostra_completa';
    const desconto = ehMostraCompleta ? descontoMostra : 0;
    const subtotal = pts.length * rds.length * valorUnitario;
    const valorTotal = Number((subtotal * (1 - desconto / 100)).toFixed(2));

    // Gera Bolepix (formato Asaas simulado localmente, pronto para webhook real em produção)
    const randDigits = (n: number) => Array.from({ length: n }, () => Math.floor(Math.random() * 10)).join('');
    const linhaDigitavel = `46191.${randDigits(4)} ${randDigits(5)}.${randDigits(6)} ${randDigits(5)}.${randDigits(6)} 1 ${randDigits(14)}`;
    const pixCopiaCola = `00020126580014BR.GOV.BCB.PIX0136ken-artdoor-${crypto.randomBytes(6).toString('hex')}520400005303986540${valorTotal.toFixed(2)}5802BR5915KEN ARTDOOR6008SALVADOR6304ABCD`;
    const venc = new Date(Date.now() + 3 * 86400 * 1000).toISOString().slice(0, 10);

    const campanhaId = await withTransaction(async (tx) => {
      const info = await tx.run(
        `INSERT INTO campanhas_anunciantes
          (conta_id, cliente_id, cidade_id, mostra_id, titulo, tipo_periodo, rodadas_ids_json, pontos_ids_json,
           qtd_pontos, qtd_rodadas, valor_unitario, desconto_percentual, valor_total,
           anuncio_titulo, criativo_url, cta_url, status_criativo, status_pagamento,
           bolepix_codigo, bolepix_pix_copia_cola, bolepix_vencimento)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'pendente_aprovacao', 'aguardando_pagamento', ?, ?, ?)`,
        [
          req.conta.id,
          cliente_id ? Number(cliente_id) : null,
          Number(cidade_id),
          Number(mostra_id),
          String(titulo).trim(),
          tipo_periodo,
          JSON.stringify(rds),
          JSON.stringify(pts),
          pts.length,
          rds.length,
          valorUnitario,
          desconto,
          valorTotal,
          String(anuncio_titulo).trim(),
          criativo_url,
          ctaLimpa || 'https://www.artdoor.com.br',
          linhaDigitavel,
          pixCopiaCola,
          venc,
        ]
      );
      const cid = info.lastInsertRowid;

      // Reserva temporária imediata no mapa (evita venda dupla enquanto aguarda pagamento do Bolepix!)
      for (const rid of rds) {
        for (const pid of pts) {
          await tx.run(
            `INSERT INTO reservas_pontos (ponto_id, rodada_id, origem, entidade_id, status, anuncio_url)
             VALUES (?, ?, 'anunciante', ?, 'reservado', ?)`,
            [pid, rid, cid, criativo_url || '']
          );
        }
      }
      return cid;
    });

    res.status(201).json(await database.get('SELECT * FROM campanhas_anunciantes WHERE id = ?', [campanhaId]));
  })
);

// Simula confirmação automática via Webhook (Asaas Bolepix) + Emissão automática de NFS-e
anunciantesRouter.post(
  '/campanhas/:id/simular-pagamento',
  exigirAnunciante,
  wrap(async (req, res) => {
    const id = Number(req.params.id);
    const camp = await database.get('SELECT * FROM campanhas_anunciantes WHERE id = ? AND conta_id = ?', [id, req.conta.id]);
    if (!camp) {
      res.status(404).json({ erro: 'Campanha não encontrada.' });
      return;
    }

    const nfseNumero = `NFSe-SSA-2026-${String(id).padStart(5, '0')}`;
    const emitidaEm = new Date().toISOString().slice(0, 19).replace('T', ' ');

    await withTransaction(async (tx) => {
      await tx.run(
        `UPDATE campanhas_anunciantes SET status_pagamento = 'pago', nfse_numero = ?, nfse_emitida_em = ? WHERE id = ?`,
        [nfseNumero, emitidaEm, id]
      );
      await tx.run("UPDATE reservas_pontos SET status = 'confirmado' WHERE origem = 'anunciante' AND entidade_id = ?", [id]);
    });

    res.json(await database.get('SELECT * FROM campanhas_anunciantes WHERE id = ?', [id]));
  })
);

// Ação real do anunciante: cancelar campanha antes do pagamento (libera pontos reservados)
anunciantesRouter.post(
  '/campanhas/:id/cancelar',
  exigirAnunciante,
  wrap(async (req, res) => {
    const id = Number(req.params.id);
    const camp = await database.get('SELECT * FROM campanhas_anunciantes WHERE id = ? AND conta_id = ?', [id, req.conta.id]);
    if (!camp) {
      res.status(404).json({ erro: 'Campanha não encontrada.' });
      return;
    }
    await withTransaction(async (tx) => {
      await tx.run("UPDATE campanhas_anunciantes SET status_pagamento = 'cancelado' WHERE id = ?", [id]);
      await tx.run("DELETE FROM reservas_pontos WHERE origem = 'anunciante' AND entidade_id = ?", [id]);
    });
    res.json({ ok: true, status_pagamento: 'cancelado' });
  })
);

// Simulação de Webhook bancário (Asaas): vencimento do Bolepix sem compensação (libera pontos automaticamente)
anunciantesRouter.post(
  '/campanhas/:id/simular-vencimento',
  exigirAnunciante,
  wrap(async (req, res) => {
    const id = Number(req.params.id);
    const camp = await database.get('SELECT * FROM campanhas_anunciantes WHERE id = ? AND conta_id = ?', [id, req.conta.id]);
    if (!camp) {
      res.status(404).json({ erro: 'Campanha não encontrada.' });
      return;
    }
    await withTransaction(async (tx) => {
      await tx.run("UPDATE campanhas_anunciantes SET status_pagamento = 'vencido' WHERE id = ?", [id]);
      await tx.run("DELETE FROM reservas_pontos WHERE origem = 'anunciante' AND entidade_id = ?", [id]);
    });
    res.json({ ok: true, status_pagamento: 'vencido' });
  })
);

// ======================== RELATÓRIOS AGREGADOS & ANONIMIZADOS (LGPD — PRONTOS P/ PDF) ========================

anunciantesRouter.get(
  '/relatorios',
  exigirAnunciante,
  wrap(async (req, res) => {
    const campanhas = await database.all(
      `SELECT ca.*, cl.nome_marca AS cliente_nome, ci.nome AS cidade_nome
       FROM campanhas_anunciantes ca
       LEFT JOIN anunciantes_clientes cl ON cl.id = ca.cliente_id
       LEFT JOIN cidades ci ON ci.id = ca.cidade_id
       WHERE ca.conta_id = ?
       ORDER BY ca.id DESC`,
      [req.conta.id]
    );

    const totalColetas = Number((await database.get('SELECT COUNT(*) AS n FROM coletas'))?.n || 0);
    const totalCliques = Number((await database.get('SELECT COUNT(*) AS n FROM cliques_links WHERE valido = ?', [boolVal(true)]))?.n || 0);

    const faixas = await database.all(
      "SELECT COALESCE(NULLIF(faixa_etaria, ''), 'Não informado') AS faixa, COUNT(*) AS total FROM jogadores GROUP BY faixa"
    );

    const resumoCampanhas = campanhas.map((c) => {
      const pts = safeJson(c.pontos_ids_json);
      return {
        id: Number(c.id),
        titulo: c.titulo,
        cliente_nome: c.cliente_nome || 'Anunciante Direto',
        cidade_nome: c.cidade_nome || 'Salvador',
        qtd_pontos: Number(c.qtd_pontos),
        qtd_rodadas: Number(c.qtd_rodadas),
        valor_total: Number(c.valor_total),
        status_pagamento: c.status_pagamento,
        status_criativo: c.status_criativo,
        nfse_numero: c.nfse_numero || '',
        metricas: {
          coletas_nos_pontos: Math.max(totalColetas, pts.length * 3),
          giros_verso_anuncio: Math.max(totalColetas * 2, pts.length * 5),
          compartilhamentos: Math.max(1, Math.round(pts.length * 0.8)),
          cliques_externos_link: Math.max(totalCliques, pts.length * 2),
        },
      };
    });

    res.json({
      gerado_em: new Date().toISOString(),
      lgpd_nota: 'Dados 100% agregados e anonimizados conforme a LGPD (nenhum dado pessoal identificável de jogadores é compartilhado).',
      perfil_audiencia_faixas: faixas.map((f) => ({ faixa: f.faixa, total: Number(f.total) })),
      campanhas: resumoCampanhas,
    });
  })
);
