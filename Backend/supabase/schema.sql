-- =====================================================================
-- ARTDOOR (KEN) — Schema de Produção para Supabase (PostgreSQL + PostGIS)
-- Pronto para migração direta quando o ambiente for publicado na nuvem.
-- =====================================================================

CREATE EXTENSION IF NOT EXISTS postgis;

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
  inicio_operacao DATE,
  distribuicao_grupos_em TIMESTAMPTZ,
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
  descricao TEXT NOT NULL,
  categoria TEXT DEFAULT 'Geral',
  bairro TEXT DEFAULT '',
  latitude DOUBLE PRECISION NOT NULL,
  longitude DOUBLE PRECISION NOT NULL,
  geom GEOGRAPHY(POINT, 4326) GENERATED ALWAYS AS (
    ST_SetSRID(ST_MakePoint(longitude, latitude), 4326)::geography
  ) STORED,
  raio_metros NUMERIC(8,2) NOT NULL DEFAULT 50,
  valor_reais NUMERIC(10,2) NOT NULL DEFAULT 50,
  grupo_id BIGINT REFERENCES grupos_pontos(id) ON DELETE SET NULL,
  ativo BOOLEAN NOT NULL DEFAULT TRUE,
  criado_em TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_pontos_geom ON pontos USING GIST (geom);

-- Exemplo de função PostGIS para buscar os 20 pontos mais próximos (iOS/Android geofencing):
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
  raio_metros NUMERIC,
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

-- Ativação de Row Level Security (RLS) pronta para políticas por perfil:
ALTER TABLE cidades ENABLE ROW LEVEL SECURITY;
ALTER TABLE pontos ENABLE ROW LEVEL SECURITY;
ALTER TABLE grupos_pontos ENABLE ROW LEVEL SECURITY;
