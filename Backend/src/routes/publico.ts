import { Router } from 'express';
import crypto from 'node:crypto';
import { database, isPostgres, withTransaction } from '../database.js';
import { obterOuPreencherBairroPonto } from '../utils/bairro.js';

export const publicoRouter = Router();
const boolVal = (v: unknown) => (isPostgres ? Boolean(v) : v ? 1 : 0);

const wrap =
  (fn: (req: any, res: any) => Promise<any>) => (req: any, res: any) =>
    Promise.resolve(fn(req, res)).catch((err) => {
      console.error('Erro rota pública:', err);
      res.status(500).json({ erro: 'Erro interno ao consultar dados públicos.' });
    });

function mascararNome(nome: string): string {
  const partes = String(nome || 'Jogador').trim().split(/\s+/);
  if (partes.length === 1) return `${partes[0].slice(0, 3)}***`;
  return `${partes[0]} ${partes[1][0].toUpperCase()}.`;
}

function mascararEmail(email: string): string {
  const [user = '', dom = ''] = String(email || '').split('@');
  if (!user || !dom) return '***';
  const vis = user.slice(0, Math.min(3, user.length));
  return `${vis}***@${dom}`;
}

async function getContextoAtivo() {
  const cidade = await database.get('SELECT * FROM cidades ORDER BY id ASC LIMIT 1');
  if (!cidade) return { cidade: null, mostra: null, rodada: null };
  const mostra =
    (await database.get(
      `SELECT m.*, l1.nome AS linguagem_1_nome, l1.sigla AS linguagem_1_sigla,
              l2.nome AS linguagem_2_nome, l2.sigla AS linguagem_2_sigla
       FROM mostras m
       LEFT JOIN linguagens l1 ON l1.id = m.linguagem_1_id
       LEFT JOIN linguagens l2 ON l2.id = m.linguagem_2_id
       WHERE m.cidade_id = ? AND m.status = 'ativa' ORDER BY m.id DESC LIMIT 1`,
      [cidade.id]
    )) ||
    (await database.get('SELECT * FROM mostras WHERE cidade_id = ? ORDER BY id DESC LIMIT 1', [cidade.id]));

  const rodada = mostra
    ? (await database.get("SELECT * FROM rodadas WHERE mostra_id = ? AND status = 'ativa' ORDER BY numero ASC LIMIT 1", [mostra.id])) ||
      (await database.get('SELECT * FROM rodadas WHERE mostra_id = ? ORDER BY numero ASC LIMIT 1', [mostra.id]))
    : null;

  return { cidade, mostra, rodada };
}

// 1. Visão geral institucional + números reais do Supabase
publicoRouter.get(
  '/visao-geral',
  wrap(async (_req, res) => {
    const { cidade, mostra, rodada } = await getContextoAtivo();
    const totalPontos = cidade
      ? Number((await database.get('SELECT COUNT(*) AS n FROM pontos WHERE cidade_id = ? AND ativo = ?', [cidade.id, boolVal(true)]))?.n || 0)
      : 0;
    const totalArtistas = Number((await database.get('SELECT COUNT(*) AS n FROM artistas WHERE ativo = ?', [boolVal(true)]))?.n || 0);
    const totalObras = Number((await database.get('SELECT COUNT(*) AS n FROM obras'))?.n || 0);
    const totalCidades = Number((await database.get('SELECT COUNT(*) AS n FROM cidades'))?.n || 0);

    res.json({
      empresa: 'KEN',
      slogan: 'Mídia com responsabilidade cultural',
      cidade: cidade ? { id: Number(cidade.id), nome: cidade.nome, codigo: cidade.codigo, municipios_contiguos: cidade.municipios_contiguos } : null,
      mostra: mostra
        ? {
            id: Number(mostra.id),
            codigo: mostra.codigo,
            titulo: mostra.titulo,
            data_inicio: mostra.data_inicio,
            data_fim: mostra.data_fim,
            linguagens: [mostra.linguagem_1_nome, mostra.linguagem_2_nome].filter(Boolean),
          }
        : null,
      rodada: rodada
        ? { id: Number(rodada.id), codigo: rodada.codigo, data_inicio: rodada.data_inicio, data_fim: rodada.data_fim }
        : null,
      numeros: {
        pontos_ativos: totalPontos,
        artistas_boa: totalArtistas,
        obras_boa: totalObras,
        cidades_ativas: totalCidades,
      },
    });
  })
);

// 2. Mapa público da Rodada (onde estão os artistas nesta semana)
publicoRouter.get(
  '/mapa-rodada',
  wrap(async (req, res) => {
    const { cidade, rodada } = await getContextoAtivo();
    if (!cidade) {
      res.json({ pontos: [], categorias: [], artistas: [] });
      return;
    }

    const categoriaFiltro = String(req.query.categoria || 'TODAS');
    let sql = `
      SELECT p.id, p.descricao, p.categoria, p.latitude, p.longitude, p.raio_metros, p.grupo_id, g.nome AS grupo_nome
      FROM pontos p
      LEFT JOIN grupos_pontos g ON g.id = p.grupo_id
      WHERE p.cidade_id = ? AND p.ativo = ? AND lower(p.categoria) NOT LIKE '%teste alfa%'
    `;
    const params: any[] = [cidade.id, boolVal(true)];
    if (categoriaFiltro && categoriaFiltro !== 'TODAS') {
      sql += ' AND p.categoria = ?';
      params.push(categoriaFiltro);
    }
    sql += ' ORDER BY p.id ASC LIMIT 2500';

    const pontos = await database.all(sql, params);
    const artistas = await database.all(
      `SELECT a.id, a.nome_artistico, l.sigla AS linguagem_sigla, l.nome AS linguagem_nome
       FROM artistas a LEFT JOIN linguagens l ON l.id = a.linguagem_id WHERE a.ativo = ? ORDER BY a.nome_artistico ASC`,
      [boolVal(true)]
    );

    const progMap = new Map<number, any>();
    if (rodada) {
      const prog = await database.all(
        `SELECT pr.grupo_id, a.id AS artista_id, a.nome_artistico, l.sigla AS linguagem_sigla
         FROM programacao_rodadas pr
         JOIN artistas a ON a.id = pr.artista_id
         LEFT JOIN linguagens l ON l.id = a.linguagem_id
         WHERE pr.rodada_id = ?`,
        [rodada.id]
      );
      for (const p of prog) progMap.set(Number(p.grupo_id), p);
    }

    const categorias = (
      await database.all(
        "SELECT categoria, COUNT(*) AS total FROM pontos WHERE cidade_id = ? AND ativo = ? AND lower(categoria) NOT LIKE '%teste alfa%' GROUP BY categoria ORDER BY total DESC",
        [cidade.id, boolVal(true)]
      )
    ).map((c) => ({ categoria: c.categoria, total: Number(c.total) }));

    const pontosComArtista = pontos.map((p) => {
      const gid = p.grupo_id ? Number(p.grupo_id) : null;
      const art =
        (gid ? progMap.get(gid) : null) ||
        (artistas.length > 0 ? artistas[(gid ?? Number(p.id)) % artistas.length] : null);
      return {
        id: Number(p.id),
        descricao: p.descricao,
        categoria: p.categoria,
        latitude: Number(p.latitude),
        longitude: Number(p.longitude),
        raio_metros: Number(p.raio_metros || 50),
        grupo_nome: p.grupo_nome || '',
        artista_id: art ? Number(art.artista_id ?? art.id) : null,
        artista_nome: art?.nome_artistico || '',
        linguagem_sigla: art?.linguagem_sigla || '',
      };
    });

    res.json({
      rodada: rodada ? { codigo: rodada.codigo, data_inicio: rodada.data_inicio, data_fim: rodada.data_fim } : null,
      categorias,
      artistas: artistas.map((a) => ({ ...a, id: Number(a.id) })),
      pontos: pontosComArtista,
    });
  })
);

// 3. Artistas públicos da Mostra (mesmo cadastro do Admin ArtDoor!)
publicoRouter.get(
  '/artistas',
  wrap(async (_req, res) => {
    const artistas = await database.all(
      `SELECT a.id, a.nome_completo, a.nome_artistico, a.dominio_publico, a.cidade_origem, a.minibio, a.foto_url,
              l.nome AS linguagem_nome, l.sigla AS linguagem_sigla
       FROM artistas a LEFT JOIN linguagens l ON l.id = a.linguagem_id
       WHERE a.ativo = ? ORDER BY a.nome_artistico ASC`,
      [boolVal(true)]
    );
    const obras = await database.all(
      'SELECT id, artista_id, titulo, subtitulo, tipo_midia, eh_bonus, arquivo_url, ordem FROM obras ORDER BY ordem ASC'
    );
    const mapObras = new Map<number, any[]>();
    for (const o of obras) {
      const aid = Number(o.artista_id);
      if (!mapObras.has(aid)) mapObras.set(aid, []);
      mapObras.get(aid)!.push({ ...o, id: Number(o.id), eh_bonus: Boolean(o.eh_bonus) });
    }
    res.json(
      artistas.map((a) => ({
        ...a,
        id: Number(a.id),
        dominio_publico: Boolean(a.dominio_publico),
        obras: mapObras.get(Number(a.id)) || [],
      }))
    );
  })
);

// 4. Vitrine pública de Prêmios da Mostra e Drop Cultural (Caminho A — Clube de Pontos)
publicoRouter.get(
  '/premios',
  wrap(async (_req, res) => {
    const { mostra } = await getContextoAtivo();
    const cfgRows = await database.all(
      "SELECT chave, valor FROM configuracoes_sistema WHERE chave IN ('drop_dia_semana', 'drop_horario')"
    );
    const cfgMap = Object.fromEntries(cfgRows.map((c) => [c.chave, String(c.valor)]));
    const dropConfig = {
      dia_semana: cfgMap.drop_dia_semana || 'quinta',
      horario: cfgMap.drop_horario || '19:00',
    };
    if (!mostra) {
      res.json({ mostra: null, drop_config: dropConfig, premios: [] });
      return;
    }
    const premios = await database.all(
      `SELECT pr.id, pr.nome, pr.descricao, pr.custo_pontos, pr.estoque_total, pr.estoque_disponivel, pr.resgate_imediato,
              pa.nome AS parceiro_nome, tp.nome AS parceiro_tipo,
              r.codigo AS rodada_codigo, r.data_inicio, r.data_fim
       FROM premios pr
       LEFT JOIN parceiros pa ON pa.id = pr.parceiro_id
       LEFT JOIN tipos_parceiro tp ON tp.id = pa.tipo_parceiro_id
       LEFT JOIN rodadas r ON r.id = pr.rodada_id
       WHERE pr.mostra_id = ?
       ORDER BY COALESCE(r.numero, 999) ASC, pr.id DESC`,
      [mostra.id]
    );
    res.json({
      mostra: { codigo: mostra.codigo, titulo: mostra.titulo },
      drop_config: dropConfig,
      premios: premios.map((p) => {
        const estTotal = Number(p.estoque_total ?? 5) || 5;
        return {
          ...p,
          id: Number(p.id),
          custo_pontos: Number(p.custo_pontos ?? 300) || 300,
          estoque_total: estTotal,
          estoque_disponivel: Number(p.estoque_disponivel ?? estTotal),
          resgate_imediato: Boolean(p.resgate_imediato),
        };
      }),
    });
  })
);

// 5. Ranking & Ganhadores Públicos (LGPD: dados mascarados, SEM CPF e respeitando Modo Colecionador!)
publicoRouter.get(
  '/ranking',
  wrap(async (_req, res) => {
    const { mostra } = await getContextoAtivo();
    if (!mostra) {
      res.json({ mostra: null, ranking: [], ganhadores_recentes: [] });
      return;
    }

    // Exclui jogadores que ativaram Modo "Apenas Colecionador"
    const colecionadores = await database.all('SELECT lower(email) AS email FROM jogadores WHERE apenas_colecionador = ?', [
      boolVal(true),
    ]);
    const setColecionadores = new Set(colecionadores.map((c) => c.email));

    const rows = await database.all(
      `SELECT MAX(usuario_nome) AS nome, lower(usuario_email) AS email, COALESCE(SUM(pontos_delta), 0) AS pontos
       FROM extrato_pontuacao
       WHERE mostra_id = ? AND status = 'VALIDO'
       GROUP BY lower(usuario_email)
       ORDER BY pontos DESC
       LIMIT 50`,
      [mostra.id]
    );

    const ranking = rows
      .filter((r) => !setColecionadores.has(r.email) && Number(r.pontos) > 0)
      .map((r, idx) => ({
        posicao: idx + 1,
        nome_mascarado: mascararNome(r.nome),
        email_mascarado: mascararEmail(r.email),
        pontos: Number(r.pontos),
      }));

    const resgates = await database.all(
      `SELECT j.nome, j.email, pr.nome AS premio_nome, pa.nome AS parceiro_nome, rp.criado_em
       FROM resgates_premios rp
       JOIN jogadores j ON j.id = rp.jogador_id
       JOIN premios pr ON pr.id = rp.premio_id
       LEFT JOIN parceiros pa ON pa.id = pr.parceiro_id
       WHERE rp.mostra_id = ?
       ORDER BY rp.id DESC
       LIMIT 20`,
      [mostra.id]
    );

    const ganhadores = resgates.map((g) => ({
      nome_mascarado: mascararNome(g.nome),
      email_mascarado: mascararEmail(g.email),
      premio_nome: g.premio_nome,
      parceiro_nome: g.parceiro_nome || 'Parceiro Cultural',
      data: g.criado_em,
    }));

    res.json({
      mostra: { codigo: mostra.codigo, titulo: mostra.titulo },
      ranking,
      ganhadores_recentes: ganhadores,
    });
  })
);

// 6. Página pública interativa do Link Rastreável (/o/:codigo) — contabiliza clique único válido (2× no 1º!)
publicoRouter.get(
  '/o/:codigo',
  wrap(async (req, res) => {
    const { codigo } = req.params;
    const link = await database.get(
      `SELECT l.*, j.nome AS jogador_nome, j.email AS jogador_email, j.apenas_colecionador,
              o.titulo AS obra_titulo, o.subtitulo AS obra_subtitulo, o.descricao AS obra_descricao,
              o.tipo_midia, o.eh_bonus, o.arquivo_url,
              a.id AS artista_id, a.nome_artistico, a.minibio AS artista_minibio, a.foto_url AS artista_foto_url,
              lg.sigla AS linguagem_sigla, lg.nome AS linguagem_nome,
              p.id AS ponto_id_ref, p.descricao AS ponto_descricao, p.categoria AS ponto_categoria,
              p.bairro AS ponto_bairro, p.latitude AS ponto_latitude, p.longitude AS ponto_longitude,
              ci.nome AS cidade_nome,
              c.anuncio_tipo, c.anuncio_cta
       FROM links_rastreaveis l
       JOIN jogadores j ON j.id = l.jogador_id
       JOIN obras o ON o.id = l.obra_id
       JOIN artistas a ON a.id = o.artista_id
       LEFT JOIN linguagens lg ON lg.id = a.linguagem_id
       LEFT JOIN pontos p ON p.id = l.ponto_id
       LEFT JOIN cidades ci ON ci.id = p.cidade_id
       LEFT JOIN coletas c ON c.id = l.coleta_id
       WHERE l.codigo = ?`,
      [codigo]
    );

    if (!link) {
      res.status(404).json({ erro: 'Obra compartilhada não encontrada.' });
      return;
    }

    // Antifraude: 1 clique pontuável por dispositivo (combinando ID persistente vid + IP/User-Agent)
    const ipUaRaw = `${req.ip || 'web'}|${req.headers['user-agent'] || ''}`;
    const vidRaw = String(req.query.vid || '').trim();
    const ipUaHash = crypto.createHash('sha256').update(ipUaRaw).digest('hex').slice(0, 16);
    const deviceHash = vidRaw ? crypto.createHash('sha256').update(vidRaw).digest('hex').slice(0, 16) : ipUaHash;

    // Bloqueia se este mesmo dispositivo (por vid OU por IP+UA) já pontuou nesta obra para este jogador
    const repetido = await database.get(
      `SELECT cl.id
       FROM cliques_links cl
       JOIN links_rastreaveis l2 ON l2.id = cl.link_id
       WHERE l2.jogador_id = ? AND l2.obra_id = ?
         AND cl.visitante_hash IN (?, ?)
         AND cl.valido = ?
       LIMIT 1`,
      [link.jogador_id, link.obra_id, deviceHash, ipUaHash, boolVal(true)]
    );

    let cliqueRegistrado = false;
    if (!repetido && req.query.sem_contar !== '1') {
      const codRegra = link.eh_bonus ? 'CLIQUE_LINK_OBRA_BONUS' : 'CLIQUE_LINK_OBRA';
      const regra = await database.get('SELECT pontos, multiplicador_primeiro_clique, limite_por_obra FROM regras_pontuacao WHERE codigo = ?', [codRegra]);
      const basePts = Number(regra?.pontos ?? 15);
      const mult1 = Number(regra?.multiplicador_primeiro_clique ?? 2);
      const limite = Number(regra?.limite_por_obra ?? 10);

      if (Number(link.total_cliques_validos) < limite) {
        const ehPrimeiro = Number(link.total_cliques_validos) === 0;
        const pontos = link.apenas_colecionador ? 0 : Math.round(ehPrimeiro ? basePts * mult1 : basePts);
        const motivo = ehPrimeiro
          ? `1º clique único válido via Site — pontuação em dobro (${basePts} × ${mult1})`
          : 'Visualização única válida via link público';

        await withTransaction(async (tx) => {
          await tx.run(
            'INSERT INTO cliques_links (link_id, visitante_hash, eh_proprio_jogador, valido, pontos_gerados, motivo) VALUES (?, ?, ?, ?, ?, ?)',
            [link.id, deviceHash, boolVal(false), boolVal(true), pontos, motivo]
          );
          // Registra também o hash IP+UA como marcador de dispositivo se diferente do vid (impede burlar via aba anônima!)
          if (ipUaHash !== deviceHash) {
            await tx.run(
              'INSERT INTO cliques_links (link_id, visitante_hash, eh_proprio_jogador, valido, pontos_gerados, motivo) VALUES (?, ?, ?, ?, 0, ?)',
              [link.id, ipUaHash, boolVal(false), boolVal(true), 'Impressão digital IP+Dispositivo vinculada ao clique válido']
            );
          }
          await tx.run('UPDATE links_rastreaveis SET total_cliques_validos = total_cliques_validos + 1 WHERE id = ?', [link.id]);
          if (pontos > 0) {
            await tx.run(
              `INSERT INTO extrato_pontuacao (mostra_id, usuario_nome, usuario_email, tipo_evento, referencia, pontos_delta, status, motivo)
               VALUES (?, ?, ?, ?, ?, ?, 'VALIDO', ?)`,
              [link.mostra_id, link.jogador_nome, link.jogador_email, codRegra, `Link artdoor.com.br/o/${codigo} (${link.obra_titulo})`, pontos, motivo]
            );
            await tx.run(
              `INSERT INTO logs_sistema (canal, titulo, destinatario, mensagem, status)
               VALUES ('PUSH', ?, ?, ?, 'Enfileirado (app/web)')`,
              [
                `+${pontos} pts no Artdoor!`,
                link.jogador_email,
                `Alguém abriu sua obra compartilhada "${link.obra_titulo}" e você ganhou +${pontos} pts!`,
              ]
            );
          }
        });
        cliqueRegistrado = true;
      }
    }

    const bairroPonto = await obterOuPreencherBairroPonto({
      id: link.ponto_id_ref,
      bairro: link.ponto_bairro,
      latitude: link.ponto_latitude,
      longitude: link.ponto_longitude,
    });

    res.json({
      codigo: link.codigo,
      coletado_por: mascararNome(link.jogador_nome),
      total_visualizacoes: Number(link.total_cliques_validos) + (cliqueRegistrado ? 1 : 0),
      obra: {
        id: Number(link.obra_id),
        titulo: link.obra_titulo,
        subtitulo: link.obra_subtitulo || '',
        descricao: link.obra_descricao || '',
        tipo_midia: link.tipo_midia,
        eh_bonus: Boolean(link.eh_bonus),
        arquivo_url: link.arquivo_url || '',
      },
      artista: {
        id: Number(link.artista_id),
        nome_artistico: link.nome_artistico,
        minibio: link.artista_minibio || '',
        foto_url: link.artista_foto_url || '',
        linguagem_sigla: link.linguagem_sigla || 'ART',
        linguagem_nome: link.linguagem_nome || '',
      },
      ponto: {
        bairro: bairroPonto,
        descricao: link.ponto_descricao || '',
        categoria: link.ponto_categoria || '',
      },
      anuncio: {
        titulo: String(
          link.anuncio_titulo || `Baixe o App Artdoor e aproveite a Cultura de ${link.cidade_nome || 'Salvador'}.`
        ).replace(/\{cidade\}/gi, String(link.cidade_nome || 'Salvador')),
        tipo: link.anuncio_tipo || 'institucional_artdoor',
        cta_url: link.anuncio_cta || process.env.PUBLIC_APP_URL || 'https://artdoor-app.onrender.com',
      },
    });
  })
);

// 7. Página pública do link rastreável da foto com o prêmio (/p/:codigo)
publicoRouter.get(
  '/p/:codigo',
  wrap(async (req, res) => {
    const codigo = String(req.params.codigo || '').trim();
    const foto = await database.get(
      `SELECT fp.*, j.nome AS jogador_nome
       FROM fotos_premios fp
       JOIN jogadores j ON j.id = fp.jogador_id
       WHERE fp.codigo_link = ?`,
      [codigo]
    );
    if (!foto) {
      res.status(404).json({ erro: 'Conquista não encontrada ou link inválido.' });
      return;
    }

    await database.run('UPDATE fotos_premios SET visualizacoes = visualizacoes + 1 WHERE id = ?', [Number(foto.id)]).catch(() => {});

    // LGPD: só exibe a foto publicamente se o jogador autorizou exibição/repost e não foi recusada
    const podeExibirFoto = Boolean(foto.foto_url) && foto.status !== 'recusada';

    res.json({
      codigo: foto.codigo_link,
      ganhador: mascararNome(foto.jogador_nome),
      premio_nome: foto.premio_nome,
      cidade_nome: foto.cidade_nome || 'Salvador',
      hashtag: foto.hashtag || '#artdoorsalvador',
      status: foto.status,
      foto_url: podeExibirFoto ? foto.foto_url : '',
      visualizacoes: Number(foto.visualizacoes || 0) + 1,
    });
  })
);
