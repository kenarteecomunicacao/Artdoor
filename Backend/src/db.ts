import { DatabaseSync } from 'node:sqlite';
import fs from 'node:fs';
import path from 'node:path';
import bcrypt from 'bcryptjs';

const dataDir = path.resolve(process.cwd(), 'data');
if (!fs.existsSync(dataDir)) {
  fs.mkdirSync(dataDir, { recursive: true });
}

export const dbPath = path.join(dataDir, 'artdoor.db');
export const db = new DatabaseSync(dbPath);

db.exec('PRAGMA foreign_keys = ON;');
db.exec('PRAGMA journal_mode = WAL;');

export function initDatabase() {
  db.exec(`
    CREATE TABLE IF NOT EXISTS usuarios_admin (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      nome TEXT NOT NULL,
      email TEXT NOT NULL UNIQUE,
      senha_hash TEXT NOT NULL,
      perfil TEXT NOT NULL DEFAULT 'super_admin',
      ativo INTEGER NOT NULL DEFAULT 1,
      criado_em TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS configuracoes_sistema (
      chave TEXT PRIMARY KEY,
      valor TEXT NOT NULL,
      descricao TEXT NOT NULL,
      atualizado_em TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS cidades (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      nome TEXT NOT NULL,
      codigo TEXT NOT NULL UNIQUE,
      uf TEXT DEFAULT '',
      pais TEXT NOT NULL DEFAULT 'Brasil',
      continente TEXT NOT NULL DEFAULT 'América do Sul',
      municipios_contiguos TEXT DEFAULT '',
      extensao_territorial TEXT DEFAULT '',
      populacao TEXT DEFAULT '',
      inicio_operacao TEXT DEFAULT '',
      distribuicao_grupos_em TEXT DEFAULT '',
      criado_em TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS importacoes_pontos (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      cidade_id INTEGER NOT NULL REFERENCES cidades(id) ON DELETE CASCADE,
      nome TEXT NOT NULL,
      nome_arquivo TEXT NOT NULL,
      formato TEXT NOT NULL,
      total_pontos INTEGER NOT NULL DEFAULT 0,
      status TEXT NOT NULL DEFAULT 'Concluído',
      mensagem_erro TEXT DEFAULT '',
      criado_em TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS grupos_pontos (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      cidade_id INTEGER NOT NULL REFERENCES cidades(id) ON DELETE CASCADE,
      nome TEXT NOT NULL,
      criado_em TEXT NOT NULL DEFAULT (datetime('now')),
      UNIQUE(cidade_id, nome)
    );

    CREATE TABLE IF NOT EXISTS pontos (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      cidade_id INTEGER NOT NULL REFERENCES cidades(id) ON DELETE CASCADE,
      importacao_id INTEGER REFERENCES importacoes_pontos(id) ON DELETE SET NULL,
      descricao TEXT NOT NULL,
      categoria TEXT DEFAULT 'Geral',
      bairro TEXT DEFAULT '',
      latitude REAL NOT NULL,
      longitude REAL NOT NULL,
      raio_metros REAL NOT NULL DEFAULT 50,
      valor_reais REAL NOT NULL DEFAULT 50,
      grupo_id INTEGER REFERENCES grupos_pontos(id) ON DELETE SET NULL,
      ativo INTEGER NOT NULL DEFAULT 1,
      criado_em TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE INDEX IF NOT EXISTS idx_pontos_cidade ON pontos(cidade_id);
    CREATE INDEX IF NOT EXISTS idx_pontos_grupo ON pontos(grupo_id);
    CREATE INDEX IF NOT EXISTS idx_pontos_categoria ON pontos(categoria);

    CREATE TABLE IF NOT EXISTS linguagens (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      nome TEXT NOT NULL,
      sigla TEXT NOT NULL UNIQUE,
      especificacoes TEXT DEFAULT '',
      criado_em TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS curadores (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      nome TEXT NOT NULL,
      email TEXT DEFAULT '',
      minibio TEXT DEFAULT '',
      linguagens_json TEXT NOT NULL DEFAULT '[]',
      criado_em TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS mostras (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      cidade_id INTEGER NOT NULL REFERENCES cidades(id) ON DELETE CASCADE,
      titulo TEXT NOT NULL,
      codigo TEXT NOT NULL UNIQUE,
      numero INTEGER NOT NULL DEFAULT 1,
      status TEXT NOT NULL DEFAULT 'rascunho',
      data_inicio TEXT NOT NULL,
      data_fim TEXT NOT NULL,
      linguagem_1_id INTEGER REFERENCES linguagens(id),
      linguagem_2_id INTEGER REFERENCES linguagens(id),
      observacoes_linguagem TEXT DEFAULT '',
      curadores_json TEXT NOT NULL DEFAULT '[]',
      criado_em TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS rodadas (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      mostra_id INTEGER NOT NULL REFERENCES mostras(id) ON DELETE CASCADE,
      numero INTEGER NOT NULL,
      codigo TEXT NOT NULL,
      data_inicio TEXT NOT NULL,
      data_fim TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'agendada',
      UNIQUE(mostra_id, numero)
    );

    CREATE TABLE IF NOT EXISTS artistas (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      nome_completo TEXT NOT NULL,
      nome_artistico TEXT NOT NULL,
      dominio_publico INTEGER NOT NULL DEFAULT 0,
      ativo INTEGER NOT NULL DEFAULT 1,
      cidade_origem TEXT DEFAULT '',
      data_nascimento TEXT DEFAULT '',
      data_falecimento TEXT DEFAULT '',
      linguagem_id INTEGER REFERENCES linguagens(id),
      minibio TEXT DEFAULT '',
      foto_url TEXT DEFAULT '',
      criado_em TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS mostra_artistas (
      mostra_id INTEGER NOT NULL REFERENCES mostras(id) ON DELETE CASCADE,
      artista_id INTEGER NOT NULL REFERENCES artistas(id) ON DELETE CASCADE,
      PRIMARY KEY (mostra_id, artista_id)
    );

    CREATE TABLE IF NOT EXISTS obras (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      artista_id INTEGER NOT NULL REFERENCES artistas(id) ON DELETE CASCADE,
      titulo TEXT NOT NULL,
      subtitulo TEXT DEFAULT '',
      descricao TEXT DEFAULT '',
      dominio_publico INTEGER NOT NULL DEFAULT 0,
      tipo_midia TEXT NOT NULL DEFAULT 'imagem',
      eh_bonus INTEGER NOT NULL DEFAULT 0,
      arquivo_url TEXT DEFAULT '',
      ordem INTEGER NOT NULL DEFAULT 1,
      criado_em TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS programacao_rodadas (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      mostra_id INTEGER NOT NULL REFERENCES mostras(id) ON DELETE CASCADE,
      rodada_id INTEGER NOT NULL REFERENCES rodadas(id) ON DELETE CASCADE,
      grupo_id INTEGER NOT NULL REFERENCES grupos_pontos(id) ON DELETE CASCADE,
      artista_id INTEGER NOT NULL REFERENCES artistas(id) ON DELETE CASCADE,
      UNIQUE(rodada_id, grupo_id),
      UNIQUE(rodada_id, artista_id)
    );

    CREATE TABLE IF NOT EXISTS tipos_parceiro (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      nome TEXT NOT NULL UNIQUE
    );

    CREATE TABLE IF NOT EXISTS parceiros (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      cidade_id INTEGER NOT NULL REFERENCES cidades(id) ON DELETE CASCADE,
      nome TEXT NOT NULL,
      tipo_parceiro_id INTEGER REFERENCES tipos_parceiro(id),
      email TEXT DEFAULT '',
      telefone TEXT DEFAULT '',
      data_assinatura TEXT DEFAULT '',
      data_renovacao TEXT DEFAULT '',
      ativo INTEGER NOT NULL DEFAULT 1,
      criado_em TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS premios (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      mostra_id INTEGER NOT NULL REFERENCES mostras(id) ON DELETE CASCADE,
      rodada_id INTEGER REFERENCES rodadas(id) ON DELETE SET NULL,
      parceiro_id INTEGER REFERENCES parceiros(id) ON DELETE SET NULL,
      nome TEXT NOT NULL,
      descricao TEXT DEFAULT '',
      percentual_troca INTEGER NOT NULL DEFAULT 70,
      anuncio_url TEXT DEFAULT '',
      pontos_alocados_json TEXT NOT NULL DEFAULT '[]',
      criado_em TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS reservas_pontos (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      ponto_id INTEGER NOT NULL REFERENCES pontos(id) ON DELETE CASCADE,
      rodada_id INTEGER NOT NULL REFERENCES rodadas(id) ON DELETE CASCADE,
      origem TEXT NOT NULL,
      entidade_id INTEGER NOT NULL,
      status TEXT NOT NULL DEFAULT 'confirmado',
      anuncio_url TEXT DEFAULT '',
      criado_em TEXT NOT NULL DEFAULT (datetime('now')),
      UNIQUE(ponto_id, rodada_id)
    );

    CREATE TABLE IF NOT EXISTS anuncios_reserva (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      cidade_id INTEGER REFERENCES cidades(id) ON DELETE CASCADE,
      titulo TEXT NOT NULL,
      tipo TEXT NOT NULL DEFAULT 'institucional_artdoor',
      arquivo_url TEXT DEFAULT '',
      cta_url TEXT DEFAULT 'https://www.artdoor.com.br',
      ativo INTEGER NOT NULL DEFAULT 1,
      criado_em TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS regras_pontuacao (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      codigo TEXT NOT NULL UNIQUE,
      nome TEXT NOT NULL,
      descricao TEXT DEFAULT '',
      pontos INTEGER NOT NULL DEFAULT 10,
      multiplicador_primeiro_clique REAL NOT NULL DEFAULT 1,
      limite_por_obra INTEGER DEFAULT NULL,
      tipo TEXT NOT NULL DEFAULT 'sistema',
      ativo INTEGER NOT NULL DEFAULT 1,
      vigencia_futura TEXT DEFAULT 'Próxima rodada',
      atualizado_em TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS extrato_pontuacao (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      mostra_id INTEGER REFERENCES mostras(id) ON DELETE SET NULL,
      rodada_id INTEGER REFERENCES rodadas(id) ON DELETE SET NULL,
      usuario_nome TEXT NOT NULL,
      usuario_email TEXT NOT NULL,
      tipo_evento TEXT NOT NULL,
      referencia TEXT DEFAULT '',
      pontos_delta INTEGER NOT NULL,
      status TEXT NOT NULL DEFAULT 'VALIDO',
      motivo TEXT DEFAULT '',
      criado_em TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS logs_sistema (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      canal TEXT NOT NULL,
      titulo TEXT NOT NULL,
      destinatario TEXT NOT NULL,
      mensagem TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'Simulado (local)',
      criado_em TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS fotos_premios (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      resgate_id INTEGER NOT NULL UNIQUE REFERENCES resgates_premios(id) ON DELETE CASCADE,
      jogador_id INTEGER NOT NULL REFERENCES jogadores(id) ON DELETE CASCADE,
      mostra_id INTEGER NOT NULL REFERENCES mostras(id) ON DELETE CASCADE,
      cidade_nome TEXT NOT NULL DEFAULT 'Salvador',
      premio_nome TEXT NOT NULL DEFAULT '',
      codigo_link TEXT NOT NULL UNIQUE,
      foto_url TEXT NOT NULL DEFAULT '',
      hashtag TEXT NOT NULL DEFAULT '#artdoorsalvador',
      declarou_maioridade_terceiros INTEGER NOT NULL DEFAULT 0,
      autorizou_repost INTEGER NOT NULL DEFAULT 0,
      status TEXT NOT NULL DEFAULT 'pendente',
      pontos_creditados INTEGER NOT NULL DEFAULT 0,
      motivo_recusa TEXT DEFAULT '',
      visualizacoes INTEGER NOT NULL DEFAULT 0,
      descarte_previsto_em TEXT,
      criado_em TEXT NOT NULL DEFAULT (datetime('now')),
      avaliado_em TEXT
    );

    CREATE TABLE IF NOT EXISTS formularios_interativos (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      cidade_id INTEGER NOT NULL REFERENCES cidades(id) ON DELETE CASCADE,
      mostra_id INTEGER REFERENCES mostras(id) ON DELETE SET NULL,
      tipo TEXT NOT NULL DEFAULT 'pesquisa',
      titulo TEXT NOT NULL,
      descricao TEXT DEFAULT '',
      pontuacao INTEGER NOT NULL DEFAULT 120,
      escopo_entrega TEXT NOT NULL DEFAULT 'todos_pontos_aleatorio',
      categorias_json TEXT NOT NULL DEFAULT '[]',
      pontos_ids_json TEXT NOT NULL DEFAULT '[]',
      perguntas_json TEXT NOT NULL DEFAULT '[]',
      ativo INTEGER NOT NULL DEFAULT 1,
      criado_em TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS formularios_participacoes (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      formulario_id INTEGER NOT NULL REFERENCES formularios_interativos(id) ON DELETE CASCADE,
      jogador_id INTEGER NOT NULL REFERENCES jogadores(id) ON DELETE CASCADE,
      ponto_id INTEGER REFERENCES pontos(id) ON DELETE SET NULL,
      acertos INTEGER,
      total_perguntas INTEGER,
      pontos_creditados INTEGER NOT NULL DEFAULT 0,
      criado_em TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS formularios_respostas_anonimas (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      formulario_id INTEGER NOT NULL REFERENCES formularios_interativos(id) ON DELETE CASCADE,
      ponto_id INTEGER REFERENCES pontos(id) ON DELETE SET NULL,
      categoria_ponto TEXT DEFAULT '',
      bairro_ponto TEXT DEFAULT '',
      respostas_json TEXT NOT NULL DEFAULT '{}',
      criado_em TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS jogadores (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      nome TEXT NOT NULL,
      email TEXT NOT NULL UNIQUE,
      senha_hash TEXT NOT NULL,
      cidade_id INTEGER REFERENCES cidades(id) ON DELETE SET NULL,
      faixa_etaria TEXT DEFAULT '',
      genero TEXT DEFAULT '',
      bairro TEXT DEFAULT '',
      interesses_json TEXT NOT NULL DEFAULT '[]',
      apenas_colecionador INTEGER NOT NULL DEFAULT 0,
      ativo INTEGER NOT NULL DEFAULT 1,
      criado_em TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS coletas (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      jogador_id INTEGER NOT NULL REFERENCES jogadores(id) ON DELETE CASCADE,
      mostra_id INTEGER NOT NULL REFERENCES mostras(id) ON DELETE CASCADE,
      rodada_id INTEGER REFERENCES rodadas(id) ON DELETE SET NULL,
      ponto_id INTEGER REFERENCES pontos(id) ON DELETE SET NULL,
      artista_id INTEGER NOT NULL REFERENCES artistas(id) ON DELETE CASCADE,
      obra_id INTEGER NOT NULL REFERENCES obras(id) ON DELETE CASCADE,
      anuncio_titulo TEXT NOT NULL DEFAULT 'ArtDoor — Mídia com responsabilidade cultural',
      anuncio_tipo TEXT NOT NULL DEFAULT 'institucional_artdoor',
      anuncio_cta TEXT NOT NULL DEFAULT 'https://www.artdoor.com.br',
      anuncio_imagem_url TEXT DEFAULT '',
      eh_bonus INTEGER NOT NULL DEFAULT 0,
      coletado_em TEXT NOT NULL DEFAULT (datetime('now')),
      UNIQUE(jogador_id, mostra_id, obra_id)
    );

    CREATE TABLE IF NOT EXISTS links_rastreaveis (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      codigo TEXT NOT NULL UNIQUE,
      jogador_id INTEGER NOT NULL REFERENCES jogadores(id) ON DELETE CASCADE,
      mostra_id INTEGER NOT NULL REFERENCES mostras(id) ON DELETE CASCADE,
      coleta_id INTEGER NOT NULL REFERENCES coletas(id) ON DELETE CASCADE,
      obra_id INTEGER NOT NULL REFERENCES obras(id) ON DELETE CASCADE,
      ponto_id INTEGER REFERENCES pontos(id) ON DELETE SET NULL,
      anuncio_titulo TEXT DEFAULT '',
      canal TEXT NOT NULL DEFAULT 'whatsapp',
      total_cliques_validos INTEGER NOT NULL DEFAULT 0,
      criado_em TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS cliques_links (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      link_id INTEGER NOT NULL REFERENCES links_rastreaveis(id) ON DELETE CASCADE,
      visitante_hash TEXT NOT NULL,
      eh_proprio_jogador INTEGER NOT NULL DEFAULT 0,
      valido INTEGER NOT NULL DEFAULT 1,
      pontos_gerados INTEGER NOT NULL DEFAULT 0,
      motivo TEXT DEFAULT '',
      criado_em TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS resgates_premios (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      jogador_id INTEGER NOT NULL REFERENCES jogadores(id) ON DELETE CASCADE,
      mostra_id INTEGER NOT NULL REFERENCES mostras(id) ON DELETE CASCADE,
      premio_id INTEGER NOT NULL REFERENCES premios(id) ON DELETE CASCADE,
      codigo_voucher TEXT NOT NULL UNIQUE,
      pontos_trocados INTEGER NOT NULL DEFAULT 0,
      percentual_aplicado INTEGER NOT NULL DEFAULT 70,
      status TEXT NOT NULL DEFAULT 'RESGATADO',
      criado_em TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS anunciantes_contas (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      tipo TEXT NOT NULL DEFAULT 'anunciante_direto',
      razao_social TEXT NOT NULL,
      nome_fantasia TEXT NOT NULL,
      cnpj TEXT DEFAULT '',
      email TEXT NOT NULL UNIQUE,
      senha_hash TEXT NOT NULL,
      telefone TEXT DEFAULT '',
      responsavel TEXT DEFAULT '',
      ativo INTEGER NOT NULL DEFAULT 1,
      criado_em TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS anunciantes_clientes (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      conta_id INTEGER NOT NULL REFERENCES anunciantes_contas(id) ON DELETE CASCADE,
      nome_marca TEXT NOT NULL,
      cnpj TEXT DEFAULT '',
      segmento TEXT DEFAULT '',
      criado_em TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS campanhas_anunciantes (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      conta_id INTEGER NOT NULL REFERENCES anunciantes_contas(id) ON DELETE CASCADE,
      cliente_id INTEGER REFERENCES anunciantes_clientes(id) ON DELETE SET NULL,
      cidade_id INTEGER NOT NULL REFERENCES cidades(id) ON DELETE CASCADE,
      mostra_id INTEGER NOT NULL REFERENCES mostras(id) ON DELETE CASCADE,
      titulo TEXT NOT NULL,
      tipo_periodo TEXT NOT NULL DEFAULT 'rodadas',
      rodadas_ids_json TEXT NOT NULL DEFAULT '[]',
      pontos_ids_json TEXT NOT NULL DEFAULT '[]',
      qtd_pontos INTEGER NOT NULL DEFAULT 0,
      qtd_rodadas INTEGER NOT NULL DEFAULT 1,
      valor_unitario REAL NOT NULL DEFAULT 50,
      desconto_percentual REAL NOT NULL DEFAULT 0,
      valor_total REAL NOT NULL DEFAULT 0,
      anuncio_titulo TEXT NOT NULL DEFAULT '',
      criativo_url TEXT DEFAULT '',
      cta_url TEXT DEFAULT 'https://www.artdoor.com.br',
      status_criativo TEXT NOT NULL DEFAULT 'pendente_aprovacao',
      motivo_recusa TEXT DEFAULT '',
      status_pagamento TEXT NOT NULL DEFAULT 'aguardando_pagamento',
      bolepix_codigo TEXT DEFAULT '',
      bolepix_pix_copia_cola TEXT DEFAULT '',
      bolepix_vencimento TEXT DEFAULT '',
      nfse_numero TEXT DEFAULT '',
      nfse_emitida_em TEXT DEFAULT '',
      criado_em TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS parceiros_contas (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      parceiro_id INTEGER NOT NULL REFERENCES parceiros(id) ON DELETE CASCADE,
      email TEXT NOT NULL UNIQUE,
      senha_hash TEXT NOT NULL,
      ativo INTEGER NOT NULL DEFAULT 1,
      criado_em TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS campanhas_parceiros (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      parceiro_id INTEGER NOT NULL REFERENCES parceiros(id) ON DELETE CASCADE,
      premio_id INTEGER REFERENCES premios(id) ON DELETE SET NULL,
      cidade_id INTEGER NOT NULL REFERENCES cidades(id) ON DELETE CASCADE,
      mostra_id INTEGER NOT NULL REFERENCES mostras(id) ON DELETE CASCADE,
      rodada_id INTEGER NOT NULL REFERENCES rodadas(id) ON DELETE CASCADE,
      pontos_ids_json TEXT NOT NULL DEFAULT '[]',
      anuncio_titulo TEXT NOT NULL DEFAULT '',
      criativo_url TEXT DEFAULT '',
      cta_url TEXT DEFAULT 'https://www.artdoor.com.br',
      status_criativo TEXT NOT NULL DEFAULT 'pendente_aprovacao',
      motivo_recusa TEXT DEFAULT '',
      criado_em TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS arquivos_midia (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      chave TEXT NOT NULL UNIQUE,
      pasta TEXT NOT NULL DEFAULT 'geral',
      nome_original TEXT NOT NULL DEFAULT '',
      mimetype TEXT NOT NULL DEFAULT 'application/octet-stream',
      tamanho_bytes INTEGER NOT NULL DEFAULT 0,
      conteudo_base64 TEXT NOT NULL,
      criado_em TEXT NOT NULL DEFAULT (datetime('now'))
    );
  `);

  // Migração segura para bancos locais já criados antes da coluna distribuicao_grupos_em
  const colsCidade = db.prepare('PRAGMA table_info(cidades)').all() as Array<{ name: string }>;
  if (!colsCidade.some((c) => c.name === 'distribuicao_grupos_em')) {
    db.exec("ALTER TABLE cidades ADD COLUMN distribuicao_grupos_em TEXT DEFAULT ''");
  }
  const colsJog = db.prepare('PRAGMA table_info(jogadores)').all() as Array<{ name: string }>;
  if (colsJog.length > 0 && !colsJog.some((c) => c.name === 'notif_prefs_json')) {
    db.exec(
      `ALTER TABLE jogadores ADD COLUMN notif_prefs_json TEXT NOT NULL DEFAULT '{"obras_proximas":true,"autores_completos":false,"rodadas_premios":true,"quizzes_pesquisas":true}'`
    );
  }
  const ensureCol = (table: string, col: string, def: string) => {
    const cols = db.prepare(`PRAGMA table_info(${table})`).all() as Array<{ name: string }>;
    if (cols.length > 0 && !cols.some((c) => c.name === col)) {
      db.exec(`ALTER TABLE ${table} ADD COLUMN ${col} ${def}`);
    }
  };
  ensureCol('anunciantes_contas', 'situacao_cadastral', "TEXT DEFAULT 'ATIVA'");
  ensureCol('anunciantes_contas', 'cnae_principal', "TEXT DEFAULT ''");
  ensureCol('anunciantes_contas', 'cnaes_secundarios_json', "TEXT DEFAULT '[]'");
  ensureCol('anunciantes_contas', 'endereco_completo', "TEXT DEFAULT ''");
  ensureCol('anunciantes_contas', 'cep', "TEXT DEFAULT ''");
  ensureCol('anunciantes_contas', 'municipio', "TEXT DEFAULT ''");
  ensureCol('anunciantes_contas', 'uf', "TEXT DEFAULT ''");
  ensureCol('anunciantes_clientes', 'razao_social', "TEXT DEFAULT ''");
  ensureCol('anunciantes_clientes', 'situacao_cadastral', "TEXT DEFAULT 'ATIVA'");
  ensureCol('anunciantes_clientes', 'cnae_principal', "TEXT DEFAULT ''");
  ensureCol('anunciantes_clientes', 'endereco_completo', "TEXT DEFAULT ''");
  ensureCol('parceiros', 'cnpj', "TEXT DEFAULT ''");
  ensureCol('parceiros', 'razao_social', "TEXT DEFAULT ''");
  ensureCol('parceiros', 'situacao_cadastral', "TEXT DEFAULT 'ATIVA'");
  ensureCol('parceiros', 'cnae_principal', "TEXT DEFAULT ''");
  ensureCol('parceiros', 'cnaes_secundarios_json', "TEXT DEFAULT '[]'");
  ensureCol('parceiros', 'endereco_completo', "TEXT DEFAULT ''");
  ensureCol('premios', 'custo_pontos', 'INTEGER NOT NULL DEFAULT 300');
  ensureCol('premios', 'estoque_total', 'INTEGER NOT NULL DEFAULT 5');
  ensureCol('premios', 'estoque_disponivel', 'INTEGER NOT NULL DEFAULT 5');
  ensureCol('premios', 'resgate_imediato', 'INTEGER NOT NULL DEFAULT 0');
  // Preenche data de distribuição para cidades que já possuem grupos criados
  db.exec(`
    UPDATE cidades
    SET distribuicao_grupos_em = (
      SELECT MIN(g.criado_em) FROM grupos_pontos g WHERE g.cidade_id = cidades.id
    )
    WHERE (distribuicao_grupos_em IS NULL OR distribuicao_grupos_em = '')
      AND EXISTS (SELECT 1 FROM grupos_pontos g WHERE g.cidade_id = cidades.id)
  `);

  seedDefaults();
}

function seedDefaults() {
  // Admin padrão inicial (alterar senha em produção)
  const adminExiste = db.prepare('SELECT id FROM usuarios_admin WHERE email = ?').get('admin@artdoor.com.br');
  if (!adminExiste) {
    const hash = bcrypt.hashSync('artdoor2026', 10);
    db.prepare(
      'INSERT INTO usuarios_admin (nome, email, senha_hash, perfil) VALUES (?, ?, ?, ?)'
    ).run('Administrador KEN', 'admin@artdoor.com.br', hash, 'super_admin');
  }

  // Configurações globais padrão
  const configs: Array<[string, string, string]> = [
    ['raio_padrao_metros', '50', 'Raio padrão (em metros) para coleta nos pontos de arte'],
    ['cooldown_horas', '3', 'Intervalo mínimo (em horas) para nova coleta no mesmo ponto'],
    ['percentual_troca_semanal', '70', 'Percentual padrão de pontuação trocado ao resgatar prêmio semanal'],
    ['prazo_aceite_premio_horas', '24', 'Prazo (em horas) para o vencedor aceitar ou recusar o prêmio semanal'],
    ['valor_padrao_ponto', '50', 'Valor único inicial (R$) por ponto/rodada no Admin Anunciantes'],
    ['min_pontos_contratacao', '10', 'Quantidade mínima de pontos por contratação no Admin Anunciantes'],
    ['min_rodadas_contratacao', '1', 'Mínimo de rodadas por contratação no Admin Anunciantes'],
    ['desconto_mostra_completa', '20', 'Desconto (%) para contratação da Mostra completa (13 rodadas)'],
    ['cota_pontos_por_premio_parceiro', '10', 'Quantidade de pontos de contrapartida por produto cultural de parceiro'],
    ['percentual_max_parceiros_cidade', '10', 'Percentual máximo (%) dos pontos da cidade destinado a parceiros culturais (permuta)'],
    ['drop_dia_semana', 'quinta', 'Dia da semana em que abre o Drop Cultural da Vitrine de Prêmios'],
    ['drop_horario', '19:00', 'Horário (Brasília) de abertura do Drop Cultural semanal'],
    ['drop_modo_teste_aberto', 'true', 'Mantém a vitrine do Drop aberta para testes locais (desativar em produção)'],
    ['trocas_repetidas_habilitado', 'false', 'Feature flag: sistema de troca de figurinhas repetidas (desligado na Fase 1)'],
  ];
  const insertCfg = db.prepare(
    'INSERT OR IGNORE INTO configuracoes_sistema (chave, valor, descricao) VALUES (?, ?, ?)'
  );
  for (const [k, v, d] of configs) {
    insertCfg.run(k, v, d);
  }

  // Linguagens padrão
  const linguagens: Array<[string, string, string]> = [
    ['Literatura', 'LIT', 'Poemas, contos, crônicas e textos autorais'],
    ['Artes Visuais', 'ART', 'Pintura, ilustração, gravura, colagem e arte digital'],
    ['Fotografia', 'FOT', 'Fotografia autoral e documental'],
    ['Música', 'MUS', 'Faixas autorais e peças sonoras curtas'],
    ['Dança', 'DAN', 'Vídeos curtos de performance e dança'],
    ['Teatro', 'TEA', 'Esquetes teatrais e monólogos curtos'],
    ['Audiovisual', 'AUD', 'Vídeo-arte e curtas verticais'],
    ['Cultura Popular', 'CUL', 'Expressões culturais tradicionais e contemporâneas'],
  ];
  const insertLang = db.prepare(
    'INSERT OR IGNORE INTO linguagens (nome, sigla, especificacoes) VALUES (?, ?, ?)'
  );
  for (const [nome, sigla, esp] of linguagens) {
    insertLang.run(nome, sigla, esp);
  }

  // Tipos de parceiros padrão
  const tiposParceiro = ['Teatro', 'Cinema', 'Circo', 'Casa de Show', 'Livraria', 'Sebo', 'Museu / Centro Cultural'];
  const insertTipo = db.prepare('INSERT OR IGNORE INTO tipos_parceiro (nome) VALUES (?)');
  for (const t of tiposParceiro) {
    insertTipo.run(t);
  }

  // Regras de pontuação padrão
  const regras: Array<[string, string, string, number, number, number | null, string]> = [
    ['COLETA_OBRA', 'Coleta de obra no ponto', 'Pontuação concedida ao coletar uma obra inédita no álbum (1x por obra)', 10, 1, 1, 'sistema'],
    ['COMPLETAR_ARTISTA', 'Completar página do artista (Obra Bônus)', 'Desbloqueio automático da 5ª obra (Obra Bônus) ao coletar as 4 regulares', 15, 1, 1, 'sistema'],
    ['COMPLETAR_ALBUM', 'Completar álbum da Mostra', 'Bônus especial ao completar todos os artistas da Mostra vigente', 100, 1, 1, 'sistema'],
    ['CLIQUE_LINK_OBRA', 'Visualização válida no link rastreável da obra', '1º clique único válido pontua em dobro (2×); cliques seguintes pontuam 1× até o limite', 15, 2, 10, 'sistema'],
    ['CLIQUE_LINK_OBRA_BONUS', 'Visualização válida no link da Obra Bônus', '1º clique único válido pontua em dobro (2×) ao compartilhar a Obra Bônus', 20, 2, 10, 'sistema'],
    ['DIVULGACAO_ARTDOOR', 'Compartilhamento da propaganda do ArtDoor', 'Cliques únicos válidos no link institucional de indicação do ArtDoor', 15, 2, 10, 'sistema'],
    ['DOWNLOAD_INDICADO', 'Download do app pelo link rastreável', 'Bônus quando um novo jogador instala e cria conta através do link rastreável', 40, 1, null, 'sistema'],
    ['PESQUISA_PERFIL', 'Responder questionário / pesquisa de perfil', 'Pesquisa voluntária não-identificável para perfilamento dos pontos de arte', 120, 1, null, 'pesquisa'],
    ['QUIZ_ARTES', 'Participar de Quiz eventual sobre artes', 'Participação em quiz cultural (pontua independentemente dos acertos)', 20, 1, null, 'quiz'],
  ];
  const insertRegra = db.prepare(
    `INSERT OR IGNORE INTO regras_pontuacao
      (codigo, nome, descricao, pontos, multiplicador_primeiro_clique, limite_por_obra, tipo)
     VALUES (?, ?, ?, ?, ?, ?, ?)`
  );
  for (const r of regras) {
    insertRegra.run(...r);
  }

  // Anúncios reserva (fallback) padrão
  const reservaExiste = db.prepare('SELECT id FROM anuncios_reserva LIMIT 1').get();
  if (!reservaExiste) {
    db.prepare(
      'INSERT INTO anuncios_reserva (cidade_id, titulo, tipo, cta_url, ativo) VALUES (?, ?, ?, ?, 1)'
    ).run(null, 'ArtDoor — Mídia com responsabilidade cultural (Institucional)', 'institucional_artdoor', 'https://www.artdoor.com.br');
    db.prepare(
      'INSERT INTO anuncios_reserva (cidade_id, titulo, tipo, cta_url, ativo) VALUES (?, ?, ?, ?, 1)'
    ).run(null, 'Anuncie sua marca neste ponto de arte — Portal do Anunciante', 'institucional_artdoor', 'https://www.artdoor.com.br/anuncie');
  }
}
