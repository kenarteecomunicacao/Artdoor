import { Router } from 'express';
import { database, isPostgres } from '../database.js';
import { exigirAuth } from '../middleware/auth.js';

export const formulariosRouter = Router();
const boolVal = (v: unknown) => (isPostgres ? Boolean(v) : v ? 1 : 0);

export interface PerguntaFormulario {
  id: string;
  enunciado: string;
  tipo_resposta: 'unica' | 'multipla' | 'texto';
  opcoes: string[];
  correta_idx?: number | null;
  explicacao?: string;
}

function safeJsonParse<T>(raw: any, fallback: T): T {
  try {
    if (raw === null || raw === undefined || raw === '') return fallback;
    return JSON.parse(String(raw)) as T;
  } catch {
    return fallback;
  }
}

const wrap =
  (fn: (req: any, res: any) => Promise<any>) => (req: any, res: any) =>
    Promise.resolve(fn(req, res)).catch((err) => {
      console.error('Erro rota formularios:', err);
      res.status(500).json({ erro: err?.message || 'Erro interno.' });
    });

function normalizarFormulario(row: any) {
  return {
    id: Number(row.id),
    cidade_id: Number(row.cidade_id),
    mostra_id: row.mostra_id ? Number(row.mostra_id) : null,
    tipo: row.tipo === 'quiz' ? 'quiz' : 'pesquisa',
    titulo: String(row.titulo || ''),
    descricao: String(row.descricao || ''),
    pontuacao: Number(row.pontuacao || 0),
    escopo_entrega: String(row.escopo_entrega || 'todos_pontos_aleatorio'),
    categorias: safeJsonParse<string[]>(row.categorias_json, []),
    pontos_ids: safeJsonParse<number[]>(row.pontos_ids_json, []).map(Number),
    perguntas: safeJsonParse<PerguntaFormulario[]>(row.perguntas_json, []),
    ativo: Boolean(row.ativo),
    criado_em: row.criado_em,
  };
}

// ======================== HELPERS COMPARTILHADOS (APP MOBILE & ADMIN ANUNCIANTES) ========================

/**
 * Busca uma Pesquisa ou Quiz elegível para disparar quando o jogador coleta uma obra
 * em um Ponto de Arte específico (priorizando pesquisas de perfilamento ainda não respondidas naquele ponto).
 */
export async function buscarFormularioElegivelNoPonto(params: {
  cidadeId: number;
  jogadorId: number;
  pontoId: number;
  pontoCategoria: string;
}) {
  const ativos = await database.all(
    `SELECT * FROM formularios_interativos
     WHERE cidade_id = ? AND ativo = ? AND escopo_entrega <> 'geral_app'
     ORDER BY CASE WHEN tipo = 'pesquisa' THEN 0 ELSE 1 END ASC, id DESC`,
    [params.cidadeId, boolVal(true)]
  );

  if (ativos.length === 0) return null;

  const participacoes = await database.all(
    'SELECT formulario_id, ponto_id FROM formularios_participacoes WHERE jogador_id = ?',
    [params.jogadorId]
  );

  for (const row of ativos) {
    const f = normalizarFormulario(row);
    if (f.perguntas.length === 0) continue;

    // Checa se o ponto atende ao escopo geolocalizado
    let elegivel = false;
    if (f.escopo_entrega === 'todos_pontos_aleatorio') {
      elegivel = true;
    } else if (f.escopo_entrega === 'categorias') {
      elegivel = f.categorias.some((c) => String(c).trim().toLowerCase() === String(params.pontoCategoria || '').trim().toLowerCase());
    } else if (f.escopo_entrega === 'pontos_especificos') {
      elegivel = f.pontos_ids.includes(params.pontoId);
    }
    if (!elegivel) continue;

    // Evita repetir o mesmo formulário para o mesmo jogador (em pesquisas: 1x por ponto; em quiz: 1x global)
    const jaFez =
      f.tipo === 'quiz'
        ? participacoes.some((p) => Number(p.formulario_id) === f.id)
        : participacoes.some((p) => Number(p.formulario_id) === f.id && Number(p.ponto_id || 0) === params.pontoId);

    if (jaFez) continue;

    // Remove gabarito antes de enviar ao jogador
    return {
      ...f,
      ponto_id: params.pontoId,
      perguntas: f.perguntas.map((q) => ({
        id: q.id,
        enunciado: q.enunciado,
        tipo_resposta: q.tipo_resposta,
        opcoes: q.opcoes || [],
      })),
    };
  }

  return null;
}

/**
 * Constrói o resumo anônimo de perfil de público por Ponto de Arte para o Admin Anunciantes,
 * aplicando k-anonimato (LGPD): só exibe o perfil de pontos com >= `minRespostas` respostas anônimas!
 */
export async function construirPerfisAnonimosPontos(cidadeId: number, minRespostas = 5) {
  const rows = await database.all(
    `SELECT r.ponto_id, r.respostas_json, f.perguntas_json
     FROM formularios_respostas_anonimas r
     JOIN formularios_interativos f ON f.id = r.formulario_id
     WHERE f.cidade_id = ? AND f.tipo = 'pesquisa' AND r.ponto_id IS NOT NULL`,
    [cidadeId]
  );

  // Agrupa por ponto_id -> pergunta -> contagem de opções
  const porPonto = new Map<
    number,
    {
      total: number;
      perguntas: Map<string, { enunciado: string; contagens: Map<string, number> }>;
    }
  >();

  for (const r of rows) {
    const pid = Number(r.ponto_id);
    if (!pid) continue;
    if (!porPonto.has(pid)) {
      porPonto.set(pid, { total: 0, perguntas: new Map() });
    }
    const bucket = porPonto.get(pid)!;
    bucket.total += 1;

    const perguntas = safeJsonParse<PerguntaFormulario[]>(r.perguntas_json, []);
    const respostas = safeJsonParse<Record<string, any>>(r.respostas_json, {});

    for (const q of perguntas) {
      if (q.tipo_resposta === 'texto') continue;
      const val = respostas[q.id];
      if (val === undefined || val === null || val === '') continue;
      const itens = Array.isArray(val) ? val : [val];
      if (!bucket.perguntas.has(q.enunciado)) {
        bucket.perguntas.set(q.enunciado, { enunciado: q.enunciado, contagens: new Map() });
      }
      const pm = bucket.perguntas.get(q.enunciado)!;
      for (const it of itens) {
        const key = String(it).trim();
        if (!key) continue;
        pm.contagens.set(key, (pm.contagens.get(key) || 0) + 1);
      }
    }
  }

  const resultado = new Map<number, { total_respostas: number; destaques: string[] }>();

  for (const [pid, data] of porPonto.entries()) {
    if (data.total < minRespostas) continue; // k-anonimato LGPD
    const destaques: string[] = [];
    for (const pm of data.perguntas.values()) {
      let topLabel = '';
      let topCount = 0;
      let totalQ = 0;
      for (const [lbl, cnt] of pm.contagens.entries()) {
        totalQ += cnt;
        if (cnt > topCount) {
          topCount = cnt;
          topLabel = lbl;
        }
      }
      if (topLabel && totalQ > 0) {
        const pct = Math.round((topCount / totalQ) * 100);
        destaques.push(`${topLabel} (${pct}%)`);
      }
      if (destaques.length >= 3) break;
    }
    resultado.set(pid, { total_respostas: data.total, destaques });
  }

  return resultado;
}

// ======================== ROTAS ADMIN ARTDOOR ========================

formulariosRouter.get(
  '/',
  exigirAuth,
  wrap(async (req, res) => {
    const cidadeId = Number(req.query.cidade_id || 1);
    const tipo = String(req.query.tipo || '').trim();
    const params: any[] = [cidadeId];
    let sql = 'SELECT * FROM formularios_interativos WHERE cidade_id = ?';
    if (tipo === 'pesquisa' || tipo === 'quiz') {
      sql += ' AND tipo = ?';
      params.push(tipo);
    }
    sql += ' ORDER BY id DESC';

    const rows = await database.all(sql, params);
    const statsResp = await database.all(
      `SELECT formulario_id, COUNT(*) AS total_respostas, COUNT(DISTINCT ponto_id) AS pontos_perfilados
       FROM formularios_respostas_anonimas
       GROUP BY formulario_id`
    );
    const statsPart = await database.all(
      `SELECT formulario_id, COUNT(*) AS total_participacoes,
              AVG(CASE WHEN total_perguntas > 0 THEN (acertos * 100.0 / total_perguntas) END) AS media_acertos
       FROM formularios_participacoes
       GROUP BY formulario_id`
    );

    const mapResp = new Map(statsResp.map((s) => [Number(s.formulario_id), s]));
    const mapPart = new Map(statsPart.map((s) => [Number(s.formulario_id), s]));

    res.json(
      rows.map((r) => {
        const f = normalizarFormulario(r);
        const sr = mapResp.get(f.id);
        const sp = mapPart.get(f.id);
        return {
          ...f,
          total_respostas: Number(sr?.total_respostas || sp?.total_participacoes || 0),
          pontos_perfilados: Number(sr?.pontos_perfilados || 0),
          media_acertos_pct:
            sp?.media_acertos !== null && sp?.media_acertos !== undefined
              ? Math.round(Number(sp.media_acertos))
              : null,
        };
      })
    );
  })
);

formulariosRouter.post(
  '/',
  exigirAuth,
  wrap(async (req, res) => {
    const {
      cidade_id = 1,
      mostra_id = null,
      tipo = 'pesquisa',
      titulo,
      descricao = '',
      pontuacao,
      escopo_entrega = 'todos_pontos_aleatorio',
      categorias = [],
      pontos_ids = [],
      perguntas = [],
      ativo = true,
    } = req.body ?? {};

    if (!titulo || !String(titulo).trim()) {
      res.status(400).json({ erro: 'Informe o título da pesquisa ou quiz.' });
      return;
    }
    if (!Array.isArray(perguntas) || perguntas.length === 0) {
      res.status(400).json({ erro: 'Adicione pelo menos 1 pergunta.' });
      return;
    }

    const tipoNorm = tipo === 'quiz' ? 'quiz' : 'pesquisa';
    const ptsDefault = tipoNorm === 'quiz' ? 20 : 120;
    const ptsVal = Number.isFinite(Number(pontuacao)) && Number(pontuacao) >= 0 ? Number(pontuacao) : ptsDefault;

    const perguntasLimpas: PerguntaFormulario[] = perguntas.map((q: any, idx: number) => ({
      id: String(q.id || `q_${idx + 1}`),
      enunciado: String(q.enunciado || '').trim(),
      tipo_resposta: q.tipo_resposta === 'multipla' || q.tipo_resposta === 'texto' ? q.tipo_resposta : 'unica',
      opcoes: Array.isArray(q.opcoes) ? q.opcoes.map((o: any) => String(o).trim()).filter(Boolean) : [],
      correta_idx:
        tipoNorm === 'quiz' && q.correta_idx !== undefined && q.correta_idx !== null && q.correta_idx !== ''
          ? Number(q.correta_idx)
          : null,
      explicacao: String(q.explicacao || '').trim(),
    }));

    if (perguntasLimpas.some((q) => !q.enunciado)) {
      res.status(400).json({ erro: 'Todas as perguntas precisam ter o enunciado preenchido.' });
      return;
    }
    if (perguntasLimpas.some((q) => q.tipo_resposta !== 'texto' && q.opcoes.length < 2)) {
      res.status(400).json({ erro: 'Perguntas de escolha precisam ter pelo menos 2 alternativas.' });
      return;
    }

    const info = await database.run(
      `INSERT INTO formularios_interativos
        (cidade_id, mostra_id, tipo, titulo, descricao, pontuacao, escopo_entrega, categorias_json, pontos_ids_json, perguntas_json, ativo)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        Number(cidade_id),
        mostra_id ? Number(mostra_id) : null,
        tipoNorm,
        String(titulo).trim(),
        String(descricao).trim(),
        ptsVal,
        String(escopo_entrega || 'todos_pontos_aleatorio'),
        JSON.stringify(Array.isArray(categorias) ? categorias : []),
        JSON.stringify(Array.isArray(pontos_ids) ? pontos_ids.map(Number).filter((n) => n > 0) : []),
        JSON.stringify(perguntasLimpas),
        boolVal(ativo),
      ]
    );

    const created = await database.get('SELECT * FROM formularios_interativos WHERE id = ?', [info.lastInsertRowid]);
    res.status(201).json(normalizarFormulario(created));
  })
);

formulariosRouter.put(
  '/:id',
  exigirAuth,
  wrap(async (req, res) => {
    const id = Number(req.params.id);
    const atualRow = await database.get('SELECT * FROM formularios_interativos WHERE id = ?', [id]);
    if (!atualRow) {
      res.status(404).json({ erro: 'Formulário não encontrado.' });
      return;
    }
    const atual = normalizarFormulario(atualRow);
    const { titulo, descricao, pontuacao, escopo_entrega, categorias, pontos_ids, perguntas, ativo } = req.body ?? {};

    await database.run(
      `UPDATE formularios_interativos
       SET titulo = ?, descricao = ?, pontuacao = ?, escopo_entrega = ?,
           categorias_json = ?, pontos_ids_json = ?, perguntas_json = ?, ativo = ?
       WHERE id = ?`,
      [
        titulo !== undefined ? String(titulo).trim() : atual.titulo,
        descricao !== undefined ? String(descricao).trim() : atual.descricao,
        pontuacao !== undefined ? Number(pontuacao) : atual.pontuacao,
        escopo_entrega !== undefined ? String(escopo_entrega) : atual.escopo_entrega,
        categorias !== undefined ? JSON.stringify(categorias) : JSON.stringify(atual.categorias),
        pontos_ids !== undefined ? JSON.stringify(pontos_ids.map(Number)) : JSON.stringify(atual.pontos_ids),
        perguntas !== undefined ? JSON.stringify(perguntas) : JSON.stringify(atual.perguntas),
        ativo !== undefined ? boolVal(ativo) : boolVal(atual.ativo),
        id,
      ]
    );

    const updated = await database.get('SELECT * FROM formularios_interativos WHERE id = ?', [id]);
    res.json(normalizarFormulario(updated));
  })
);

formulariosRouter.delete(
  '/:id',
  exigirAuth,
  wrap(async (req, res) => {
    await database.run('DELETE FROM formularios_interativos WHERE id = ?', [Number(req.params.id)]);
    res.json({ ok: true });
  })
);

// Relatório estatístico 100% ANÔNIMO (LGPD), filtrável por Ponto de Arte ou Categoria
formulariosRouter.get(
  '/:id/relatorio',
  exigirAuth,
  wrap(async (req, res) => {
    const id = Number(req.params.id);
    const pontoIdFiltro = req.query.ponto_id ? Number(req.query.ponto_id) : null;
    const catFiltro = String(req.query.categoria || '').trim();

    const row = await database.get('SELECT * FROM formularios_interativos WHERE id = ?', [id]);
    if (!row) {
      res.status(404).json({ erro: 'Formulário não encontrado.' });
      return;
    }
    const form = normalizarFormulario(row);

    const todasRespostas = await database.all(
      `SELECT r.*, p.descricao AS ponto_descricao
       FROM formularios_respostas_anonimas r
       LEFT JOIN pontos p ON p.id = r.ponto_id
       WHERE r.formulario_id = ?
       ORDER BY r.id DESC`,
      [id]
    );

    // Lista de pontos e categorias que receberam respostas (para o filtro no Admin)
    const pontosMap = new Map<number, { ponto_id: number; descricao: string; categoria: string; bairro: string; total: number }>();
    const catsMap = new Map<string, number>();

    for (const r of todasRespostas) {
      const cat = String(r.categoria_ponto || '').trim();
      if (cat) catsMap.set(cat, (catsMap.get(cat) || 0) + 1);
      if (r.ponto_id) {
        const pid = Number(r.ponto_id);
        const ex = pontosMap.get(pid);
        if (ex) ex.total += 1;
        else {
          pontosMap.set(pid, {
            ponto_id: pid,
            descricao: r.ponto_descricao || `Ponto #${pid}`,
            categoria: cat,
            bairro: r.bairro_ponto || '',
            total: 1,
          });
        }
      }
    }

    const filtradas = todasRespostas.filter((r) => {
      if (pontoIdFiltro && Number(r.ponto_id || 0) !== pontoIdFiltro) return false;
      if (catFiltro && String(r.categoria_ponto || '').trim() !== catFiltro) return false;
      return true;
    });

    const resumoPerguntas = form.perguntas.map((q) => {
      const contagens = new Map<string, number>();
      for (const op of q.opcoes || []) contagens.set(op, 0);
      const textos: string[] = [];
      let totalRespQ = 0;

      for (const r of filtradas) {
        const parsed = safeJsonParse<Record<string, any>>(r.respostas_json, {});
        const v = parsed[q.id];
        if (v === undefined || v === null || v === '') continue;
        totalRespQ += 1;
        if (q.tipo_resposta === 'texto') {
          textos.push(String(v).trim());
        } else {
          const arr = Array.isArray(v) ? v : [v];
          for (const item of arr) {
            const lbl = String(item).trim();
            contagens.set(lbl, (contagens.get(lbl) || 0) + 1);
          }
        }
      }

      return {
        id: q.id,
        enunciado: q.enunciado,
        tipo_resposta: q.tipo_resposta,
        total_respostas: totalRespQ,
        alternativas: Array.from(contagens.entries()).map(([opcao, votos]) => ({
          opcao,
          votos,
          percentual: totalRespQ > 0 ? Math.round((votos / totalRespQ) * 100) : 0,
        })),
        textos_anonimos: textos.slice(0, 30),
      };
    });

    res.json({
      formulario: form,
      total_respostas_geral: todasRespostas.length,
      total_respostas_filtrado: filtradas.length,
      pontos_perfilados: Array.from(pontosMap.values()).sort((a, b) => b.total - a.total),
      categorias_perfiladas: Array.from(catsMap.entries())
        .map(([categoria, total]) => ({ categoria, total }))
        .sort((a, b) => b.total - a.total),
      perguntas: resumoPerguntas,
    });
  })
);
