-- =====================================================================
-- ARTDOOR (KEN) — Extensão Fase 4 (Admin Anunciantes + Admin Parceiros)
-- =====================================================================

CREATE TABLE IF NOT EXISTS anunciantes_contas (
  id BIGSERIAL PRIMARY KEY,
  tipo TEXT NOT NULL DEFAULT 'anunciante_direto', -- 'agencia' | 'anunciante_direto'
  razao_social TEXT NOT NULL,
  nome_fantasia TEXT NOT NULL,
  cnpj TEXT DEFAULT '',
  situacao_cadastral TEXT DEFAULT 'ATIVA',
  cnae_principal TEXT DEFAULT '',
  cnaes_secundarios_json TEXT DEFAULT '[]',
  endereco_completo TEXT DEFAULT '',
  cep TEXT DEFAULT '',
  municipio TEXT DEFAULT '',
  uf TEXT DEFAULT '',
  email TEXT NOT NULL UNIQUE,
  senha_hash TEXT NOT NULL,
  telefone TEXT DEFAULT '',
  responsavel TEXT DEFAULT '',
  ativo BOOLEAN NOT NULL DEFAULT TRUE,
  criado_em TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS anunciantes_clientes (
  id BIGSERIAL PRIMARY KEY,
  conta_id BIGINT NOT NULL REFERENCES anunciantes_contas(id) ON DELETE CASCADE,
  nome_marca TEXT NOT NULL,
  razao_social TEXT DEFAULT '',
  cnpj TEXT DEFAULT '',
  situacao_cadastral TEXT DEFAULT 'ATIVA',
  cnae_principal TEXT DEFAULT '',
  endereco_completo TEXT DEFAULT '',
  segmento TEXT DEFAULT '',
  criado_em TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS campanhas_anunciantes (
  id BIGSERIAL PRIMARY KEY,
  conta_id BIGINT NOT NULL REFERENCES anunciantes_contas(id) ON DELETE CASCADE,
  cliente_id BIGINT REFERENCES anunciantes_clientes(id) ON DELETE SET NULL,
  cidade_id BIGINT NOT NULL REFERENCES cidades(id) ON DELETE CASCADE,
  mostra_id BIGINT NOT NULL REFERENCES mostras(id) ON DELETE CASCADE,
  titulo TEXT NOT NULL,
  tipo_periodo TEXT NOT NULL DEFAULT 'rodadas', -- 'mostra_completa' | 'rodadas'
  rodadas_ids_json TEXT NOT NULL DEFAULT '[]',
  pontos_ids_json TEXT NOT NULL DEFAULT '[]',
  qtd_pontos INTEGER NOT NULL DEFAULT 0,
  qtd_rodadas INTEGER NOT NULL DEFAULT 1,
  valor_unitario DOUBLE PRECISION NOT NULL DEFAULT 50,
  desconto_percentual DOUBLE PRECISION NOT NULL DEFAULT 0,
  valor_total DOUBLE PRECISION NOT NULL DEFAULT 0,
  anuncio_titulo TEXT NOT NULL DEFAULT '',
  criativo_url TEXT DEFAULT '',
  cta_url TEXT DEFAULT 'https://www.artdoor.com.br',
  status_criativo TEXT NOT NULL DEFAULT 'pendente_aprovacao', -- 'pendente_aprovacao' | 'aprovado' | 'recusado'
  motivo_recusa TEXT DEFAULT '',
  status_pagamento TEXT NOT NULL DEFAULT 'aguardando_pagamento', -- 'aguardando_pagamento' | 'pago' | 'vencido' | 'cancelado'
  bolepix_codigo TEXT DEFAULT '',
  bolepix_pix_copia_cola TEXT DEFAULT '',
  bolepix_vencimento TEXT DEFAULT '',
  nfse_numero TEXT DEFAULT '',
  nfse_emitida_em TEXT DEFAULT '',
  criado_em TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS parceiros_contas (
  id BIGSERIAL PRIMARY KEY,
  parceiro_id BIGINT NOT NULL REFERENCES parceiros(id) ON DELETE CASCADE,
  email TEXT NOT NULL UNIQUE,
  senha_hash TEXT NOT NULL,
  ativo BOOLEAN NOT NULL DEFAULT TRUE,
  criado_em TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS campanhas_parceiros (
  id BIGSERIAL PRIMARY KEY,
  parceiro_id BIGINT NOT NULL REFERENCES parceiros(id) ON DELETE CASCADE,
  premio_id BIGINT REFERENCES premios(id) ON DELETE SET NULL,
  cidade_id BIGINT NOT NULL REFERENCES cidades(id) ON DELETE CASCADE,
  mostra_id BIGINT NOT NULL REFERENCES mostras(id) ON DELETE CASCADE,
  rodada_id BIGINT NOT NULL REFERENCES rodadas(id) ON DELETE CASCADE,
  pontos_ids_json TEXT NOT NULL DEFAULT '[]',
  anuncio_titulo TEXT NOT NULL DEFAULT '',
  criativo_url TEXT DEFAULT '',
  cta_url TEXT DEFAULT 'https://www.artdoor.com.br',
  status_criativo TEXT NOT NULL DEFAULT 'pendente_aprovacao',
  motivo_recusa TEXT DEFAULT '',
  criado_em TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE anunciantes_contas ENABLE ROW LEVEL SECURITY;
ALTER TABLE anunciantes_clientes ENABLE ROW LEVEL SECURITY;
ALTER TABLE campanhas_anunciantes ENABLE ROW LEVEL SECURITY;
ALTER TABLE parceiros_contas ENABLE ROW LEVEL SECURITY;
ALTER TABLE campanhas_parceiros ENABLE ROW LEVEL SECURITY;
