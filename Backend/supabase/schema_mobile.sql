-- =====================================================================
-- ARTDOOR (KEN) — Extensão Fase 2 (App Mobile) para Supabase PostgreSQL
-- =====================================================================

CREATE TABLE IF NOT EXISTS jogadores (
  id BIGSERIAL PRIMARY KEY,
  nome TEXT NOT NULL,
  email TEXT NOT NULL UNIQUE,
  senha_hash TEXT NOT NULL,
  cidade_id BIGINT REFERENCES cidades(id) ON DELETE SET NULL,
  faixa_etaria TEXT DEFAULT '',
  genero TEXT DEFAULT '',
  bairro TEXT DEFAULT '',
  interesses_json TEXT NOT NULL DEFAULT '[]',
  apenas_colecionador BOOLEAN NOT NULL DEFAULT FALSE,
  notif_prefs_json TEXT NOT NULL DEFAULT '{"obras_proximas":true,"autores_completos":false,"rodadas_premios":true,"quizzes_pesquisas":true}',
  ativo BOOLEAN NOT NULL DEFAULT TRUE,
  criado_em TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS coletas (
  id BIGSERIAL PRIMARY KEY,
  jogador_id BIGINT NOT NULL REFERENCES jogadores(id) ON DELETE CASCADE,
  mostra_id BIGINT NOT NULL REFERENCES mostras(id) ON DELETE CASCADE,
  rodada_id BIGINT REFERENCES rodadas(id) ON DELETE SET NULL,
  ponto_id BIGINT REFERENCES pontos(id) ON DELETE SET NULL,
  artista_id BIGINT NOT NULL REFERENCES artistas(id) ON DELETE CASCADE,
  obra_id BIGINT NOT NULL REFERENCES obras(id) ON DELETE CASCADE,
  anuncio_titulo TEXT NOT NULL DEFAULT 'ArtDoor — Mídia com responsabilidade cultural',
  anuncio_tipo TEXT NOT NULL DEFAULT 'institucional_artdoor',
  anuncio_cta TEXT NOT NULL DEFAULT 'https://www.artdoor.com.br',
  anuncio_imagem_url TEXT DEFAULT '',
  eh_bonus BOOLEAN NOT NULL DEFAULT FALSE,
  coletado_em TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(jogador_id, mostra_id, obra_id)
);

CREATE INDEX IF NOT EXISTS idx_coletas_jogador_ponto ON coletas(jogador_id, ponto_id, coletado_em DESC);

CREATE TABLE IF NOT EXISTS links_rastreaveis (
  id BIGSERIAL PRIMARY KEY,
  codigo TEXT NOT NULL UNIQUE,
  jogador_id BIGINT NOT NULL REFERENCES jogadores(id) ON DELETE CASCADE,
  mostra_id BIGINT NOT NULL REFERENCES mostras(id) ON DELETE CASCADE,
  coleta_id BIGINT NOT NULL REFERENCES coletas(id) ON DELETE CASCADE,
  obra_id BIGINT NOT NULL REFERENCES obras(id) ON DELETE CASCADE,
  ponto_id BIGINT REFERENCES pontos(id) ON DELETE SET NULL,
  anuncio_titulo TEXT DEFAULT '',
  canal TEXT NOT NULL DEFAULT 'whatsapp',
  total_cliques_validos INTEGER NOT NULL DEFAULT 0,
  criado_em TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS cliques_links (
  id BIGSERIAL PRIMARY KEY,
  link_id BIGINT NOT NULL REFERENCES links_rastreaveis(id) ON DELETE CASCADE,
  visitante_hash TEXT NOT NULL,
  eh_proprio_jogador BOOLEAN NOT NULL DEFAULT FALSE,
  valido BOOLEAN NOT NULL DEFAULT TRUE,
  pontos_gerados INTEGER NOT NULL DEFAULT 0,
  motivo TEXT DEFAULT '',
  criado_em TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS resgates_premios (
  id BIGSERIAL PRIMARY KEY,
  jogador_id BIGINT NOT NULL REFERENCES jogadores(id) ON DELETE CASCADE,
  mostra_id BIGINT NOT NULL REFERENCES mostras(id) ON DELETE CASCADE,
  premio_id BIGINT NOT NULL REFERENCES premios(id) ON DELETE CASCADE,
  codigo_voucher TEXT NOT NULL UNIQUE,
  pontos_trocados INTEGER NOT NULL DEFAULT 0,
  percentual_aplicado INTEGER NOT NULL DEFAULT 70,
  status TEXT NOT NULL DEFAULT 'RESGATADO',
  criado_em TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE jogadores ENABLE ROW LEVEL SECURITY;
ALTER TABLE coletas ENABLE ROW LEVEL SECURITY;
ALTER TABLE links_rastreaveis ENABLE ROW LEVEL SECURITY;
ALTER TABLE cliques_links ENABLE ROW LEVEL SECURITY;
ALTER TABLE resgates_premios ENABLE ROW LEVEL SECURITY;
