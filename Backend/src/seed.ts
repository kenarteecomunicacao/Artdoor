import fs from 'node:fs';
import path from 'node:path';
import { db, initDatabase } from './db.js';
import { parseGeoFile } from './parsers/geoParser.js';

initDatabase();

console.log('Iniciando carga inicial do ARTDOOR (Salvador + KML real)...');

// 1. Cidade Salvador (conurbação)
let salvador = db.prepare("SELECT * FROM cidades WHERE codigo = 'SSA'").get() as any;
if (!salvador) {
  const info = db
    .prepare(`
      INSERT INTO cidades
        (nome, codigo, uf, pais, continente, municipios_contiguos, extensao_territorial, populacao, inicio_operacao)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `)
    .run(
      'Salvador',
      'SSA',
      'BA',
      'Brasil',
      'América do Sul',
      'Salvador, Lauro de Freitas, Simões Filho, Camaçari, Candeias, Vera Cruz, Itaparica, Madre de Deus, Dias d\'Ávila, São Francisco do Conde',
      '4.375 km² (RMS)',
      '3.919.864 hab.',
      '2026-01-05'
    );
  salvador = db.prepare('SELECT * FROM cidades WHERE id = ?').get(info.lastInsertRowid);
  console.log('Cidade Salvador (SSA) criada.');
}

// 2. Importação dos 2.291 pontos reais do arquivo KML na pasta Documentacao
const pontosExistentes = (db.prepare('SELECT COUNT(*) AS n FROM pontos WHERE cidade_id = ?').get(salvador.id) as any).n;
const kmlPath = path.resolve(process.cwd(), '..', 'Documentacao', 'Artdoor - Pontos de Arte.kml');

if (pontosExistentes === 0 && fs.existsSync(kmlPath)) {
  const raw = fs.readFileSync(kmlPath, 'utf8');
  const { formato, pontos } = parseGeoFile(path.basename(kmlPath), raw);
  const impInfo = db
    .prepare(
      'INSERT INTO importacoes_pontos (cidade_id, nome, nome_arquivo, formato, total_pontos, status) VALUES (?, ?, ?, ?, ?, ?)'
    )
    .run(salvador.id, 'Carga Inicial — Pontos de Arte Salvador', path.basename(kmlPath), formato, pontos.length, 'Concluído');

  const insPonto = db.prepare(
    `INSERT INTO pontos (cidade_id, importacao_id, descricao, categoria, bairro, latitude, longitude, raio_metros, valor_reais)
     VALUES (?, ?, ?, ?, ?, ?, ?, 50, 50)`
  );

  db.exec('BEGIN');
  try {
    for (const p of pontos) {
      insPonto.run(salvador.id, Number(impInfo.lastInsertRowid), p.descricao, p.categoria, p.bairro, p.latitude, p.longitude);
    }
    db.exec('COMMIT');
    console.log(`${pontos.length} pontos reais importados do KML para Salvador!`);
  } catch (e) {
    db.exec('ROLLBACK');
    throw e;
  }
}

// 3. Criar 32 grupos equilibrados (A.001..A.032) excluindo camada Teste Alfa, se ainda não existirem
const gruposExistentes = (db.prepare('SELECT COUNT(*) AS n FROM grupos_pontos WHERE cidade_id = ?').get(salvador.id) as any).n;
if (gruposExistentes === 0) {
  const pontosAtivos = db
    .prepare("SELECT id FROM pontos WHERE cidade_id = ? AND lower(categoria) NOT LIKE '%teste alfa%' ORDER BY categoria ASC, id ASC")
    .all(salvador.id) as Array<{ id: number }>;

  if (pontosAtivos.length >= 32) {
    db.exec('BEGIN');
    const insGrupo = db.prepare('INSERT INTO grupos_pontos (cidade_id, nome) VALUES (?, ?)');
    const gIds: number[] = [];
    for (let i = 1; i <= 32; i++) {
      const info = insGrupo.run(salvador.id, `A.${String(i).padStart(3, '0')}`);
      gIds.push(Number(info.lastInsertRowid));
    }
    const updPonto = db.prepare('UPDATE pontos SET grupo_id = ? WHERE id = ?');
    pontosAtivos.forEach((p, idx) => updPonto.run(gIds[idx % 32], p.id));
    db.prepare("UPDATE cidades SET distribuicao_grupos_em = datetime('now', 'localtime') WHERE id = ?").run(salvador.id);
    db.exec('COMMIT');
    console.log(`32 grupos equilibrados (A.001 a A.032) gerados com ${pontosAtivos.length} pontos.`);
  }
}

// 4. Curadores, Mostra piloto (13 rodadas), Artistas piloto (4 + 1 Bônus), Parceiro e Extrato Auditável de exemplo
const curadorCount = (db.prepare('SELECT COUNT(*) AS n FROM curadores').get() as any).n;
if (curadorCount === 0) {
  const c1 = db
    .prepare('INSERT INTO curadores (nome, email, minibio, linguagens_json) VALUES (?, ?, ?, ?)')
    .run('Daniela Fernandes', 'daniela@curadoria.art.br', 'Curadora de Literatura contemporânea baiana e pesquisa editorial.', '["LIT"]');
  const c2 = db
    .prepare('INSERT INTO curadores (nome, email, minibio, linguagens_json) VALUES (?, ?, ?, ?)')
    .run('Linda Bezerra', 'linda@curadoria.art.br', 'Crítica e curadora de Artes Visuais e ocupações urbanas.', '["ART"]');

  const lit = db.prepare("SELECT id FROM linguagens WHERE sigla = 'LIT'").get() as any;
  const art = db.prepare("SELECT id FROM linguagens WHERE sigla = 'ART'").get() as any;

  const mostraInfo = db
    .prepare(`
      INSERT INTO mostras
        (cidade_id, titulo, codigo, numero, status, data_inicio, data_fim, linguagem_1_id, linguagem_2_id, observacoes_linguagem, curadores_json)
      VALUES (?, ?, ?, 1, 'ativa', '2026-01-05', '2026-04-05', ?, ?, 'Mostra inaugural piloto em Salvador', ?)
    `)
    .run(
      salvador.id,
      'Mostra Piloto Salvador — Verão',
      'SSA 01 JAN26 - ABR26 (LIT - ART)',
      lit.id,
      art.id,
      JSON.stringify([Number(c1.lastInsertRowid), Number(c2.lastInsertRowid)])
    );
  const mostraId = Number(mostraInfo.lastInsertRowid);

  // 13 rodadas semanais (segunda a domingo)
  const insRodada = db.prepare(
    'INSERT INTO rodadas (mostra_id, numero, codigo, data_inicio, data_fim, status) VALUES (?, ?, ?, ?, ?, ?)'
  );
  const base = new Date(2026, 0, 5);
  let primeiraRodadaId = 0;
  for (let i = 0; i < 13; i++) {
    const ini = new Date(base.getTime());
    ini.setDate(ini.getDate() + i * 7);
    const fim = new Date(ini.getTime());
    fim.setDate(fim.getDate() + 6);
    const fmt = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    const rInfo = insRodada.run(mostraId, i + 1, `${String(i + 1).padStart(2, '0')}-13/JAN26`, fmt(ini), fmt(fim), i === 0 ? 'ativa' : 'agendada');
    if (i === 0) primeiraRodadaId = Number(rInfo.lastInsertRowid);
  }

  // 4 artistas piloto completos (cada um com 4 obras regulares + 1 Obra Bônus)
  const artistasPiloto = [
    {
      nome_completo: 'João Filho da Silva',
      nome_artistico: 'João Filho',
      dp: 0,
      lang: lit.id,
      bio: 'Poeta e cronista soteropolitano com obras dedicadas ao cotidiano da Baía de Todos os Santos.',
      obras: ['Maré de Barra', 'Farol da Manhã', 'Calçada Portuguesa', 'Vento no Porto', 'Poema Secreto do Sol (Bônus)'],
    },
    {
      nome_completo: 'Joaquim Maria Machado de Assis',
      nome_artistico: 'Machado de Assis',
      dp: 1,
      lang: lit.id,
      bio: 'Um dos maiores nomes da literatura brasileira e fundador da Academia Brasileira de Letras (Domínio Público).',
      obras: ['O Espelho (Trecho)', 'A Cartomante (Trecho)', 'Missa do Galo (Trecho)', 'Teoria do Medalhão (Trecho)', 'A Carolina — Soneto (Bônus)'],
    },
    {
      nome_completo: 'Marina Costa Oliveira',
      nome_artistico: 'Marina Costa',
      dp: 0,
      lang: art.id,
      bio: 'Artista visual baiana focada em geometria urbana, cores tropicais e gravura digital.',
      obras: ['Horizonte Urbano', 'Arcos do Pelourinho', 'Luz de Itapuã', 'Ladeira Viva', 'Série Ouro — Edição Bônus'],
    },
    {
      nome_completo: 'Berthe Marie Pauline Morisot',
      nome_artistico: 'Berthe Morisot',
      dp: 1,
      lang: art.id,
      bio: 'Pintora impressionista francesa de destaque no século XIX (Domínio Público).',
      obras: ['O Berço', 'Leitura à Sombra', 'Porto de Lorient', 'Dia de Verão', 'No Jardim — Obra Especial (Bônus)'],
    },
  ];

  const insArtista = db.prepare(`
    INSERT INTO artistas (nome_completo, nome_artistico, dominio_publico, ativo, cidade_origem, linguagem_id, minibio)
    VALUES (?, ?, ?, 1, 'Salvador', ?, ?)
  `);
  const insObra = db.prepare(`
    INSERT INTO obras (artista_id, titulo, dominio_publico, tipo_midia, eh_bonus, ordem)
    VALUES (?, ?, ?, 'imagem', ?, ?)
  `);
  const insMA = db.prepare('INSERT INTO mostra_artistas (mostra_id, artista_id) VALUES (?, ?)');

  const artistaIds: number[] = [];
  for (const a of artistasPiloto) {
    const info = insArtista.run(a.nome_completo, a.nome_artistico, a.dp, a.lang, a.bio);
    const aid = Number(info.lastInsertRowid);
    artistaIds.push(aid);
    insMA.run(mostraId, aid);
    a.obras.forEach((tit, idx) => {
      insObra.run(aid, tit, a.dp, idx === 4 ? 1 : 0, idx + 1);
    });
  }

  // Parceiro cultural e prêmio de exemplo
  const tipoTeatro = db.prepare("SELECT id FROM tipos_parceiro WHERE nome = 'Teatro'").get() as any;
  const parcInfo = db
    .prepare(`
      INSERT INTO parceiros (cidade_id, nome, tipo_parceiro_id, email, data_assinatura, data_renovacao)
      VALUES (?, 'Teatro Castro Alves', ?, 'parcerias@tca.ba.gov.br', '2026-01-02', '2026-07-02')
    `)
    .run(salvador.id, tipoTeatro?.id || null);

  db.prepare(`
    INSERT INTO premios (mostra_id, rodada_id, parceiro_id, nome, descricao, percentual_troca, pontos_alocados_json)
    VALUES (?, ?, ?, 'Par de Ingressos — Espetáculo da Semana', 'Válido para sessão de sexta ou sábado na Sala Principal', 70, '[]')
  `).run(mostraId, primeiraRodadaId, Number(parcInfo.lastInsertRowid));

  // Exemplos reais no Ledger Auditável (mostrando transparência e bloqueio antifraude!)
  const insLedger = db.prepare(`
    INSERT INTO extrato_pontuacao (mostra_id, rodada_id, usuario_nome, usuario_email, tipo_evento, referencia, pontos_delta, status, motivo)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);
  insLedger.run(mostraId, primeiraRodadaId, 'Camila Souza', 'camila.souza@email.com', 'COLETA_OBRA', 'Poema "Maré de Barra" • Ponto BSR1 - SSAbaBR - 0001', 10, 'VALIDO', 'Coleta confirmada dentro do raio de 50m');
  insLedger.run(mostraId, primeiraRodadaId, 'Camila Souza', 'camila.souza@email.com', 'CLIQUE_LINK_OBRA', 'Link artdoor.com.br/o/k9P2xM (1º clique válido — 2×)', 30, 'VALIDO', 'Bônus de 1º clique único válido (15 × 2)');
  insLedger.run(mostraId, primeiraRodadaId, 'Camila Souza', 'camila.souza@email.com', 'CLIQUE_LINK_OBRA', 'Link artdoor.com.br/o/k9P2xM', 0, 'BLOQUEADO_ANTIFRAUDE', 'Auto-clique detectado (mesmo dispositivo do jogador)');
  insLedger.run(mostraId, primeiraRodadaId, 'Rafael Mendes', 'rafael.m@email.com', 'COMPLETAR_ARTISTA', 'João Filho — Obra Bônus desbloqueada', 15, 'VALIDO', '4 obras regulares coletadas; 5ª Obra Bônus liberada');

  console.log('Dados piloto (curadores, Mostra 13 rodadas, artistas B.O.A., parceiro e extrato auditável) carregados!');
}

console.log('Carga inicial concluída com sucesso.');
