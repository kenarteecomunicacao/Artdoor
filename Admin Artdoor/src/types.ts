export interface UsuarioAdmin {
  id: number;
  nome: string;
  email: string;
  perfil: string;
  ativo?: number;
  criado_em?: string;
}

export interface Configuracao {
  chave: string;
  valor: string;
  descricao: string;
  atualizado_em: string;
}

export interface Cidade {
  id: number;
  nome: string;
  codigo: string;
  uf: string;
  pais: string;
  continente: string;
  municipios_contiguos: string;
  extensao_territorial: string;
  populacao: string;
  inicio_operacao: string;
  distribuicao_grupos_em?: string;
  total_pontos?: number;
  total_grupos?: number;
  total_mostras?: number;
}

export interface Ponto {
  id: number;
  cidade_id: number;
  descricao: string;
  categoria: string;
  bairro: string;
  latitude: number;
  longitude: number;
  raio_metros: number;
  valor_reais: number;
  grupo_id: number | null;
  grupo_nome?: string | null;
  ativo: number;
}

export interface ImportacaoPontos {
  id: number;
  cidade_id: number;
  nome: string;
  nome_arquivo: string;
  formato: string;
  total_pontos: number;
  status: string;
  mensagem_erro: string;
  criado_em: string;
}

export interface GrupoPontos {
  id: number;
  cidade_id: number;
  nome: string;
  total_pontos: number;
}

export interface Linguagem {
  id: number;
  nome: string;
  sigla: string;
  especificacoes: string;
}

export interface Curador {
  id: number;
  nome: string;
  email: string;
  minibio: string;
  linguagens: string[];
}

export interface Rodada {
  id: number;
  mostra_id: number;
  numero: number;
  codigo: string;
  data_inicio: string;
  data_fim: string;
  status: string;
}

export interface Mostra {
  id: number;
  cidade_id: number;
  titulo: string;
  codigo: string;
  numero: number;
  status: string;
  data_inicio: string;
  data_fim: string;
  linguagem_1_id: number;
  linguagem_2_id: number | null;
  linguagem_1_nome?: string;
  linguagem_1_sigla?: string;
  linguagem_2_nome?: string;
  linguagem_2_sigla?: string;
  observacoes_linguagem: string;
  curadores?: number[];
  curadores_nomes?: string[];
  total_rodadas?: number;
  total_artistas?: number;
  total_programacao?: number;
  rodadas?: Rodada[];
}

export interface Obra {
  id?: number;
  artista_id?: number;
  titulo: string;
  subtitulo: string;
  descricao: string;
  dominio_publico: boolean | number;
  tipo_midia: 'imagem' | 'imagem_com_audio' | 'audio' | 'video';
  eh_bonus: boolean | number;
  arquivo_url: string;
  ordem?: number;
}

export interface Artista {
  id: number;
  nome_completo: string;
  nome_artistico: string;
  dominio_publico: number;
  ativo: number;
  cidade_origem: string;
  data_nascimento: string;
  data_falecimento: string;
  linguagem_id: number;
  linguagem_nome?: string;
  linguagem_sigla?: string;
  minibio: string;
  foto_url: string;
  obras: Obra[];
}

export interface ProgramacaoItem {
  id: number;
  mostra_id: number;
  rodada_id: number;
  rodada_numero: number;
  rodada_codigo: string;
  data_inicio: string;
  data_fim: string;
  grupo_id: number;
  grupo_nome: string;
  total_pontos_grupo: number;
  artista_id: number;
  nome_artistico: string;
  linguagem_sigla: string;
  linguagem_nome: string;
}

export interface Parceiro {
  id: number;
  cidade_id: number;
  nome: string;
  tipo_parceiro_id: number | null;
  tipo_nome?: string;
  email: string;
  telefone: string;
  data_assinatura: string;
  data_renovacao: string;
}

export interface Premio {
  id: number;
  mostra_id: number;
  rodada_id: number | null;
  rodada_codigo?: string;
  rodada_numero?: number;
  parceiro_id: number | null;
  parceiro_nome?: string;
  nome: string;
  descricao: string;
  percentual_troca: number;
  custo_pontos?: number;
  estoque_total?: number;
  estoque_disponivel?: number;
  resgate_imediato?: boolean | number;
  anuncio_url: string;
  pontos_alocados: number[];
}

export interface AnuncioReserva {
  id: number;
  cidade_id: number | null;
  titulo: string;
  tipo: 'institucional_artdoor' | 'filantropico';
  arquivo_url: string;
  cta_url: string;
  ativo: number;
}

export interface RegraPontuacao {
  id: number;
  codigo: string;
  nome: string;
  descricao: string;
  pontos: number;
  multiplicador_primeiro_clique: number;
  limite_por_obra: number | null;
  tipo: string;
  ativo: number;
  vigencia_futura: string;
}

export interface ExtratoItem {
  id: number;
  usuario_nome: string;
  usuario_email: string;
  tipo_evento: string;
  referencia: string;
  pontos_delta: number;
  status: string;
  motivo: string;
  criado_em: string;
}
