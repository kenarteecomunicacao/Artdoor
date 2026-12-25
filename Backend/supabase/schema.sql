-- =====================================================================
-- ARTDOOR (KEN) — Schema Completo para Supabase (PostgreSQL + PostGIS)
-- Todas as tabelas da Fase 1 + base pronta para Fases 2, 3 e 4
-- =====================================================================

CREATE EXTENSION IF NOT EXISTS postgis;

CREATE TABLE IF NOT EXISTS usuarios_admin (
  id BIGSERIAL PRIMARY KEY,
  nome TEXT NOT NULL,
  email TEXT NOT NULL UNIQUE,
  senha_hash TEXT NOT NULL,
  perfil TEXT NOT NULL DEFAULT 'super_admin',
  ativo BOOLEAN NOT NULL DEFAULT TRUE,
  criado_em TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS configuracoes_sistema (
  chave TEXT PRIMARY KEY,
  valor TEXT NOT NULL,
  descricao TEXT NOT NULL,
  atualizado_em TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS cidades (
  id BIGSERIAL PRIMARY KEY,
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
  criado_em TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS importacoes_pontos (
  id BIGSERIAL PRIMARY KEY,
  cidade_id BIGINT NOT NULL REFERENCES cidades(id) ON DELETE CASCADE,
  nome TEXT NOT NULL,
  nome_arquivo TEXT NOT NULL,
  formato TEXT NOT NULL,
  total_pontos INTEGER NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'Concluído',
  mensagem_erro TEXT DEFAULT '',
  criado_em TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS grupos_pontos (
  id BIGSERIAL PRIMARY KEY,
  cidade_id BIGINT NOT NULL REFERENCES cidades(id) ON DELETE CASCADE,
  nome TEXT NOT NULL,
  criado_em TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(cidade_id, nome)
);

CREATE TABLE IF NOT EXISTS pontos (
  id BIGSERIAL PRIMARY KEY,
  cidade_id BIGINT NOT NULL REFERENCES cidades(id) ON DELETE CASCADE,
  importacao_id BIGINT REFERENCES importacoes_pontos(id) ON DELETE SET NULL,
  descricao TEXT NOT NULL,
  categoria TEXT DEFAULT 'Geral',
  bairro TEXT DEFAULT '',
  latitude DOUBLE PRECISION NOT NULL,
  longitude DOUBLE PRECISION NOT NULL,
  geom GEOGRAPHY(POINT, 4326) GENERATED ALWAYS AS (
    ST_SetSRID(ST_MakePoint(longitude, latitude), 4326)::geography
  ) STORED,
  raio_metros DOUBLE PRECISION NOT NULL DEFAULT 50,
  valor_reais DOUBLE PRECISION NOT NULL DEFAULT 50,
  grupo_id BIGINT REFERENCES grupos_pontos(id) ON DELETE SET NULL,
  ativo BOOLEAN NOT NULL DEFAULT TRUE,
  criado_em TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_pontos_cidade ON pontos(cidade_id);
CREATE INDEX IF NOT EXISTS idx_pontos_grupo ON pontos(grupo_id);
CREATE INDEX IF NOT EXISTS idx_pontos_categoria ON pontos(categoria);
CREATE INDEX IF NOT EXISTS idx_pontos_geom ON pontos USING GIST (geom);

CREATE TABLE IF NOT EXISTS linguagens (
  id BIGSERIAL PRIMARY KEY,
  nome TEXT NOT NULL,
  sigla TEXT NOT NULL UNIQUE,
  especificacoes TEXT DEFAULT '',
  criado_em TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS curadores (
  id BIGSERIAL PRIMARY KEY,
  nome TEXT NOT NULL,
  email TEXT DEFAULT '',
  minibio TEXT DEFAULT '',
  linguagens_json TEXT NOT NULL DEFAULT '[]',
  criado_em TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS mostras (
  id BIGSERIAL PRIMARY KEY,
  cidade_id BIGINT NOT NULL REFERENCES cidades(id) ON DELETE CASCADE,
  titulo TEXT NOT NULL,
  codigo TEXT NOT NULL UNIQUE,
  numero INTEGER NOT NULL DEFAULT 1,
  status TEXT NOT NULL DEFAULT 'rascunho',
  data_inicio TEXT NOT NULL,
  data_fim TEXT NOT NULL,
  linguagem_1_id BIGINT REFERENCES linguagens(id),
  linguagem_2_id BIGINT REFERENCES linguagens(id),
  observacoes_linguagem TEXT DEFAULT '',
  curadores_json TEXT NOT NULL DEFAULT '[]',
  criado_em TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS rodadas (
  id BIGSERIAL PRIMARY KEY,
  mostra_id BIGINT NOT NULL REFERENCES mostras(id) ON DELETE CASCADE,
  numero INTEGER NOT NULL,
  codigo TEXT NOT NULL,
  data_inicio TEXT NOT NULL,
  data_fim TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'agendada',
  UNIQUE(mostra_id, numero)
);

CREATE TABLE IF NOT EXISTS artistas (
  id BIGSERIAL PRIMARY KEY,
  nome_completo TEXT NOT NULL,
  nome_artistico TEXT NOT NULL,
  dominio_publico BOOLEAN NOT NULL DEFAULT FALSE,
  ativo BOOLEAN NOT NULL DEFAULT TRUE,
  cidade_origem TEXT DEFAULT '',
  data_nascimento TEXT DEFAULT '',
  data_falecimento TEXT DEFAULT '',
  linguagem_id BIGINT REFERENCES linguagens(id),
  minibio TEXT DEFAULT '',
  foto_url TEXT DEFAULT '',
  criado_em TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS mostra_artistas (
  mostra_id BIGINT NOT NULL REFERENCES mostras(id) ON DELETE CASCADE,
  artista_id BIGINT NOT NULL REFERENCES artistas(id) ON DELETE CASCADE,
  PRIMARY KEY (mostra_id, artista_id)
);

CREATE TABLE IF NOT EXISTS obras (
  id BIGSERIAL PRIMARY KEY,
  artista_id BIGINT NOT NULL REFERENCES artistas(id) ON DELETE CASCADE,
  titulo TEXT NOT NULL,
  subtitulo TEXT DEFAULT '',
  descricao TEXT DEFAULT '',
  dominio_publico BOOLEAN NOT NULL DEFAULT FALSE,
  tipo_midia TEXT NOT NULL DEFAULT 'imagem',
  eh_bonus BOOLEAN NOT NULL DEFAULT FALSE,
  arquivo_url TEXT DEFAULT '',
  ordem INTEGER NOT NULL DEFAULT 1,
  criado_em TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS programacao_rodadas (
  id BIGSERIAL PRIMARY KEY,
  mostra_id BIGINT NOT NULL REFERENCES mostras(id) ON DELETE CASCADE,
  rodada_id BIGINT NOT NULL REFERENCES rodadas(id) ON DELETE CASCADE,
  grupo_id BIGINT NOT NULL REFERENCES grupos_pontos(id) ON DELETE CASCADE,
  artista_id BIGINT NOT NULL REFERENCES artistas(id) ON DELETE CASCADE,
  UNIQUE(rodada_id, grupo_id),
  UNIQUE(rodada_id, artista_id)
);

CREATE TABLE IF NOT EXISTS tipos_parceiro (
  id BIGSERIAL PRIMARY KEY,
  nome TEXT NOT NULL UNIQUE
);

CREATE TABLE IF NOT EXISTS parceiros (
  id BIGSERIAL PRIMARY KEY,
  cidade_id BIGINT NOT NULL REFERENCES cidades(id) ON DELETE CASCADE,
  nome TEXT NOT NULL,
  tipo_parceiro_id BIGINT REFERENCES tipos_parceiro(id),
  email TEXT DEFAULT '',
  telefone TEXT DEFAULT '',
  data_assinatura TEXT DEFAULT '',
  data_renovacao TEXT DEFAULT '',
  ativo BOOLEAN NOT NULL DEFAULT TRUE,
  criado_em TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS premios (
  id BIGSERIAL PRIMARY KEY,
  mostra_id BIGINT NOT NULL REFERENCES mostras(id) ON DELETE CASCADE,
  rodada_id BIGINT REFERENCES rodadas(id) ON DELETE SET NULL,
  parceiro_id BIGINT REFERENCES parceiros(id) ON DELETE SET NULL,
  nome TEXT NOT NULL,
  descricao TEXT DEFAULT '',
  percentual_troca INTEGER NOT NULL DEFAULT 70,
  anuncio_url TEXT DEFAULT '',
  pontos_alocados_json TEXT NOT NULL DEFAULT '[]',
  criado_em TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS reservas_pontos (
  id BIGSERIAL PRIMARY KEY,
  ponto_id BIGINT NOT NULL REFERENCES pontos(id) ON DELETE CASCADE,
  rodada_id BIGINT NOT NULL REFERENCES rodadas(id) ON DELETE CASCADE,
  origem TEXT NOT NULL,
  entidade_id BIGINT NOT NULL,
  status TEXT NOT NULL DEFAULT 'confirmado',
  anuncio_url TEXT DEFAULT '',
  criado_em TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(ponto_id, rodada_id)
);

CREATE TABLE IF NOT EXISTS anuncios_reserva (
  id BIGSERIAL PRIMARY KEY,
  cidade_id BIGINT REFERENCES cidades(id) ON DELETE CASCADE,
  titulo TEXT NOT NULL,
  tipo TEXT NOT NULL DEFAULT 'institucional_artdoor',
  arquivo_url TEXT DEFAULT '',
  cta_url TEXT DEFAULT 'https://www.artdoor.com.br',
  ativo BOOLEAN NOT NULL DEFAULT TRUE,
  criado_em TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS regras_pontuacao (
  id BIGSERIAL PRIMARY KEY,
  codigo TEXT NOT NULL UNIQUE,
  nome TEXT NOT NULL,
  descricao TEXT DEFAULT '',
  pontos INTEGER NOT NULL DEFAULT 10,
  multiplicador_primeiro_clique DOUBLE PRECISION NOT NULL DEFAULT 1,
  limite_por_obra INTEGER DEFAULT NULL,
  tipo TEXT NOT NULL DEFAULT 'sistema',
  ativo BOOLEAN NOT NULL DEFAULT TRUE,
  vigencia_futura TEXT DEFAULT 'Próxima rodada',
  atualizado_em TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS extrato_pontuacao (
  id BIGSERIAL PRIMARY KEY,
  mostra_id BIGINT REFERENCES mostras(id) ON DELETE SET NULL,
  rodada_id BIGINT REFERENCES rodadas(id) ON DELETE SET NULL,
  usuario_nome TEXT NOT NULL,
  usuario_email TEXT NOT NULL,
  tipo_evento TEXT NOT NULL,
  referencia TEXT DEFAULT '',
  pontos_delta INTEGER NOT NULL,
  status TEXT NOT NULL DEFAULT 'VALIDO',
  motivo TEXT DEFAULT '',
  criado_em TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS logs_sistema (
  id BIGSERIAL PRIMARY KEY,
  canal TEXT NOT NULL,
  titulo TEXT NOT NULL,
  destinatario TEXT NOT NULL,
  mensagem TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'Registrado',
  criado_em TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Função PostGIS para buscar os 20 pontos mais próximos (Geofencing iOS/Android na Fase 2)
CREATE OR REPLACE FUNCTION buscar_pontos_proximos(
  p_lat DOUBLE PRECISION,
  p_lng DOUBLE PRECISION,
  p_limite INT DEFAULT 20
)
RETURNS TABLE (
  id BIGINT,
  descricao TEXT,
  categoria TEXT,
  latitude DOUBLE PRECISION,
  longitude DOUBLE PRECISION,
  raio_metros DOUBLE PRECISION,
  distancia_metros DOUBLE PRECISION
)
LANGUAGE SQL STABLE AS $$
  SELECT
    p.id, p.descricao, p.categoria, p.latitude, p.longitude, p.raio_metros,
    ST_Distance(p.geom, ST_SetSRID(ST_MakePoint(p_lng, p_lat), 4326)::geography) AS distancia_metros
  FROM pontos p
  WHERE p.ativo = TRUE
  ORDER BY p.geom <-> ST_SetSRID(ST_MakePoint(p_lng, p_lat), 4326)::geography
  LIMIT p_limite;
$$;

-- Ativação de Row Level Security (RLS) nas tabelas (acesso pelo Backend via role postgres/service_role)
ALTER TABLE usuarios_admin ENABLE ROW LEVEL SECURITY;
ALTER TABLE configuracoes_sistema ENABLE ROW LEVEL SECURITY;
ALTER TABLE cidades ENABLE ROW LEVEL SECURITY;
ALTER TABLE importacoes_pontos ENABLE ROW LEVEL SECURITY;
ALTER TABLE grupos_pontos ENABLE ROW LEVEL SECURITY;
ALTER TABLE pontos ENABLE ROW LEVEL SECURITY;
ALTER TABLE linguagens ENABLE ROW LEVEL SECURITY;
ALTER TABLE curadores ENABLE ROW LEVEL SECURITY;
ALTER TABLE mostras ENABLE ROW LEVEL SECURITY;
ALTER TABLE rodadas ENABLE ROW LEVEL SECURITY;
ALTER TABLE artistas ENABLE ROW LEVEL SECURITY;
ALTER TABLE mostra_artistas ENABLE ROW LEVEL SECURITY;
ALTER TABLE obras ENABLE ROW LEVEL SECURITY;
ALTER TABLE programacao_rodadas ENABLE ROW LEVEL SECURITY;
ALTER TABLE tipos_parceiro ENABLE ROW LEVEL SECURITY;
ALTER TABLE parceiros ENABLE ROW LEVEL SECURITY;
ALTER TABLE premios ENABLE ROW LEVEL SECURITY;
ALTER TABLE reservas_pontos ENABLE ROW LEVEL SECURITY;
ALTER TABLE anuncios_reserva ENABLE ROW LEVEL SECURITY;
ALTER TABLE regras_pontuacao ENABLE ROW LEVEL SECURITY;
ALTER TABLE extrato_pontuacao ENABLE ROW LEVEL SECURITY;
ALTER TABLE logs_sistema ENABLE ROW LEVEL SECURITY;
