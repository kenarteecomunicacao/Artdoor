import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ClipboardList,
  HelpCircle,
  Plus,
  Trash2,
  BarChart3,
  MapPin,
  CheckCircle2,
  AlertCircle,
  Power,
  Sparkles,
  X,
  ShieldCheck,
} from 'lucide-react';
import { api } from '../api';
import type { Cidade } from '../types';

interface SurveysQuizTabProps {
  cidade: Cidade;
}

interface PerguntaForm {
  id: string;
  enunciado: string;
  tipo_resposta: 'unica' | 'multipla' | 'texto';
  opcoes: string[];
  correta_idx: number | null;
  explicacao: string;
}

const PERGUNTA_VAZIA = (idx: number, ehQuiz: boolean): PerguntaForm => ({
  id: `q_${Date.now()}_${idx}`,
  enunciado: '',
  tipo_resposta: 'unica',
  opcoes: ['', ''],
  correta_idx: ehQuiz ? 0 : null,
  explicacao: '',
});

const MODELO_PESQUISA_PONTO: PerguntaForm[] = [
  {
    id: 'p_faixa',
    enunciado: 'Qual é a sua faixa etária?',
    tipo_resposta: 'unica',
    opcoes: ['18 a 24 anos', '25 a 34 anos', '35 a 49 anos', '50 anos ou mais'],
    correta_idx: null,
    explicacao: '',
  },
  {
    id: 'p_deslocamento',
    enunciado: 'Como você costuma circular por este local?',
    tipo_resposta: 'unica',
    opcoes: ['A pé / Bicicleta', 'Transporte público', 'Carro / Moto', 'App de transporte'],
    correta_idx: null,
    explicacao: '',
  },
  {
    id: 'p_interesses',
    enunciado: 'O que você mais costuma buscar nesta região? (pode marcar mais de um)',
    tipo_resposta: 'multipla',
    opcoes: ['Cultura e Arte', 'Gastronomia / Cafés', 'Compras / Serviços', 'Trabalho / Estudo', 'Lazer ao ar livre'],
    correta_idx: null,
    explicacao: '',
  },
];

const MODELO_QUIZ_CULTURAL: PerguntaForm[] = [
  {
    id: 'qz_1',
    enunciado: 'Qual poeta português criou os heterônimos Alberto Caeiro, Álvaro de Campos e Ricardo Reis?',
    tipo_resposta: 'unica',
    opcoes: ['Fernando Pessoa', 'Luís de Camões', 'Antero de Quental', 'Guerra Junqueiro'],
    correta_idx: 0,
    explicacao: 'Fernando Pessoa criou mais de 70 heterônimos, cada um com biografia e estilo literário próprios.',
  },
  {
    id: 'qz_2',
    enunciado: 'Qual famosa pintura renascentista de Leonardo da Vinci está exposta no Museu do Louvre?',
    tipo_resposta: 'unica',
    opcoes: ['A Noite Estrelada', 'Mona Lisa', 'O Grito', 'Guernica'],
    correta_idx: 1,
    explicacao: 'A Mona Lisa (La Gioconda) foi pintada por volta de 1503 e é uma das obras mais visitadas do mundo.',
  },
];

const LABEL_ESCOPO: Record<string, string> = {
  todos_pontos_aleatorio: 'Todos os Pontos (aleatório após coleta)',
  categorias: 'Categorias específicas de Pontos',
  pontos_especificos: 'Pontos de Arte específicos',
  geral_app: 'Geral no App (aba Ranking)',
};

export const SurveysQuizTab: React.FC<SurveysQuizTabProps> = ({ cidade }) => {
  const [sub, setSub] = useState<'pesquisa' | 'quiz'>('pesquisa');
  const [lista, setLista] = useState<any[]>([]);
  const [categoriasCidade, setCategoriasCidade] = useState<Array<{ categoria: string; total: number }>>([]);
  const [pontosCidade, setPontosCidade] = useState<Array<{ id: number; descricao: string; categoria: string; bairro?: string }>>([]);
  const [buscaPonto, setBuscaPonto] = useState('');

  const [msg, setMsg] = useState('');
  const [erro, setErro] = useState('');
  const [salvando, setSalvando] = useState(false);

  // Formulário de criação
  const [titulo, setTitulo] = useState('');
  const [descricao, setDescricao] = useState('');
  const [pontuacao, setPontuacao] = useState(120);
  const [escopoEntrega, setEscopoEntrega] = useState<'todos_pontos_aleatorio' | 'categorias' | 'pontos_especificos' | 'geral_app'>('todos_pontos_aleatorio');
  const [categoriasSel, setCategoriasSel] = useState<string[]>([]);
  const [pontosSel, setPontosSel] = useState<number[]>([]);
  const [perguntas, setPerguntas] = useState<PerguntaForm[]>([PERGUNTA_VAZIA(1, false)]);

  // Relatório anônimo
  const [relatorio, setRelatorio] = useState<any>(null);
  const [relatorioCatFiltro, setRelatorioCatFiltro] = useState('');
  const [relatorioPontoFiltro, setRelatorioPontoFiltro] = useState('');

  const carregar = useCallback(async () => {
    const [forms, resumoCid, pts] = await Promise.all([
      api<any[]>(`/api/formularios?cidade_id=${cidade.id}`),
      api<any>(`/api/cidades/${cidade.id}/resumo`),
      api<any[]>(`/api/cidades/${cidade.id}/pontos?limite=500`),
    ]);
    setLista(forms);
    setCategoriasCidade(resumoCid?.categorias || []);
    setPontosCidade(
      (pts || []).map((p: any) => ({
        id: Number(p.id),
        descricao: p.descricao,
        categoria: p.categoria,
        bairro: p.bairro || '',
      }))
    );
  }, [cidade.id]);

  useEffect(() => {
    carregar();
  }, [carregar]);

  function trocarSub(novo: 'pesquisa' | 'quiz') {
    setSub(novo);
    setErro('');
    setMsg('');
    setTitulo('');
    setDescricao('');
    setPontuacao(novo === 'quiz' ? 20 : 120);
    setEscopoEntrega(novo === 'quiz' ? 'geral_app' : 'todos_pontos_aleatorio');
    setCategoriasSel([]);
    setPontosSel([]);
    setPerguntas([PERGUNTA_VAZIA(1, novo === 'quiz')]);
  }

  function aplicarModeloPronto() {
    setErro('');
    if (sub === 'pesquisa') {
      setTitulo('Perfil do Público nos Pontos de Arte');
      setDescricao('Pesquisa rápida e 100% anônima (LGPD) para mapear o perfil de quem circula por este local.');
      setPontuacao(120);
      setEscopoEntrega('todos_pontos_aleatorio');
      setPerguntas(MODELO_PESQUISA_PONTO.map((q) => ({ ...q, opcoes: [...q.opcoes] })));
    } else {
      setTitulo('Quiz Cultural da Mostra');
      setDescricao('Responda sobre os artistas e obras da Mostra — você pontua pela participação, independente dos acertos!');
      setPontuacao(20);
      setEscopoEntrega('geral_app');
      setPerguntas(MODELO_QUIZ_CULTURAL.map((q) => ({ ...q, opcoes: [...q.opcoes] })));
    }
  }

  async function criarFormulario(e: React.FormEvent) {
    e.preventDefault();
    setErro('');
    setMsg('');
    if (escopoEntrega === 'categorias' && categoriasSel.length === 0) {
      setErro('Selecione pelo menos 1 categoria de pontos.');
      return;
    }
    if (escopoEntrega === 'pontos_especificos' && pontosSel.length === 0) {
      setErro('Selecione pelo menos 1 Ponto de Arte específico.');
      return;
    }

    setSalvando(true);
    try {
      await api('/api/formularios', {
        method: 'POST',
        body: JSON.stringify({
          cidade_id: cidade.id,
          tipo: sub,
          titulo,
          descricao,
          pontuacao: Number(pontuacao),
          escopo_entrega: escopoEntrega,
          categorias: categoriasSel,
          pontos_ids: pontosSel,
          perguntas,
          ativo: true,
        }),
      });
      setMsg(
        sub === 'pesquisa'
          ? `Questionário de pesquisa "${titulo}" criado e ativo!`
          : `Quiz cultural "${titulo}" criado e ativo!`
      );
      trocarSub(sub);
      await carregar();
    } catch (err: any) {
      setErro(err?.message || 'Erro ao salvar.');
    } finally {
      setSalvando(false);
    }
  }

  async function alternarAtivo(f: any) {
    await api(`/api/formularios/${f.id}`, { method: 'PUT', body: JSON.stringify({ ativo: !f.ativo }) });
    setMsg(`"${f.titulo}" ${!f.ativo ? 'ativado' : 'pausado'}.`);
    await carregar();
  }

  async function excluirFormulario(f: any) {
    if (!window.confirm(`Excluir "${f.titulo}" e suas respostas anônimas?`)) return;
    await api(`/api/formularios/${f.id}`, { method: 'DELETE' });
    setMsg(`"${f.titulo}" excluído.`);
    await carregar();
  }

  async function abrirRelatorio(formId: number, cat = '', pontoId = '') {
    const qs = new URLSearchParams();
    if (cat) qs.set('categoria', cat);
    if (pontoId) qs.set('ponto_id', pontoId);
    const data = await api(`/api/formularios/${formId}/relatorio?${qs.toString()}`);
    setRelatorio(data);
    setRelatorioCatFiltro(cat);
    setRelatorioPontoFiltro(pontoId);
  }

  const filtrados = useMemo(() => lista.filter((f) => f.tipo === sub), [lista, sub]);

  const pontosBuscados = useMemo(() => {
    const q = buscaPonto.trim().toLowerCase();
    if (!q) return pontosCidade.slice(0, 40);
    return pontosCidade
      .filter(
        (p) =>
          p.descricao.toLowerCase().includes(q) ||
          p.categoria.toLowerCase().includes(q) ||
          (p.bairro || '').toLowerCase().includes(q)
      )
      .slice(0, 40);
  }, [pontosCidade, buscaPonto]);

  return (
    <div className="space-y-5">
      {/* Cabeçalho + Sub-abas */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-[#1E2C3E]">Pesquisas de Perfil & Quizzes Culturais</h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Dispare pesquisas anônimas (LGPD) em Pontos de Arte específicos para construir o perfil de audiência para os
            anunciantes, e crie Quizzes culturais pontuáveis.
          </p>
        </div>

        <div className="inline-flex bg-white border border-slate-200 rounded-xl p-1 gap-1 text-xs font-semibold">
          <button
            type="button"
            onClick={() => trocarSub('pesquisa')}
            className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg transition cursor-pointer ${
              sub === 'pesquisa' ? 'bg-[#1E2C3E] text-white' : 'text-slate-600 hover:bg-slate-100'
            }`}
          >
            <ClipboardList className="w-3.5 h-3.5" />
            Pesquisas de Perfil ({lista.filter((f) => f.tipo === 'pesquisa').length})
          </button>
          <button
            type="button"
            onClick={() => trocarSub('quiz')}
            className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg transition cursor-pointer ${
              sub === 'quiz' ? 'bg-[#1E2C3E] text-white' : 'text-slate-600 hover:bg-slate-100'
            }`}
          >
            <HelpCircle className="w-3.5 h-3.5" />
            Quizzes Culturais ({lista.filter((f) => f.tipo === 'quiz').length})
          </button>
        </div>
      </div>

      {msg && (
        <div className="flex items-center gap-2 text-xs font-medium text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-xl px-4 py-3">
          <CheckCircle2 className="w-4 h-4 shrink-0" /> {msg}
        </div>
      )}
      {erro && (
        <div className="flex items-center gap-2 text-xs font-medium text-[#E04428] bg-red-50 border border-red-200 rounded-xl px-4 py-3">
          <AlertCircle className="w-4 h-4 shrink-0" /> {erro}
        </div>
      )}

      <div className="grid lg:grid-cols-12 gap-5">
        {/* Lista existente */}
        <div className="lg:col-span-5 bg-white rounded-2xl border border-slate-200 p-5 space-y-3 h-fit">
          <h3 className="font-bold text-sm text-[#1E2C3E] flex items-center gap-2">
            {sub === 'pesquisa' ? (
              <>
                <ClipboardList className="w-4 h-4 text-[#0088CC]" /> Pesquisas Cadastradas ({filtrados.length})
              </>
            ) : (
              <>
                <HelpCircle className="w-4 h-4 text-[#E04428]" /> Quizzes Cadastrados ({filtrados.length})
              </>
            )}
          </h3>

          {filtrados.length === 0 ? (
            <div className="text-xs text-slate-400 py-8 text-center">
              Nenhum item cadastrado ainda. Use o formulário ao lado ou clique em <strong>Carregar modelo pronto</strong>!
            </div>
          ) : (
            <div className="space-y-3">
              {filtrados.map((f) => (
                <div key={f.id} className="rounded-xl border border-slate-200 p-3.5 bg-slate-50/50 space-y-2">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="font-bold text-sm text-[#1E2C3E]">{f.titulo}</div>
                      {f.descricao && <p className="text-xs text-slate-500 mt-0.5 line-clamp-2">{f.descricao}</p>}
                    </div>
                    <span
                      className={`px-2 py-0.5 rounded-full text-[10px] font-bold shrink-0 ${
                        f.ativo ? 'bg-emerald-100 text-emerald-800' : 'bg-slate-200 text-slate-600'
                      }`}
                    >
                      {f.ativo ? 'Ativo' : 'Pausado'}
                    </span>
                  </div>

                  <div className="flex flex-wrap gap-1.5 text-[11px]">
                    <span className="px-2 py-0.5 rounded bg-blue-50 text-[#0088CC] font-bold">
                      +{f.pontuacao} pts
                    </span>
                    <span className="px-2 py-0.5 rounded bg-slate-200/70 text-slate-700 font-medium inline-flex items-center gap-1">
                      <MapPin className="w-3 h-3 text-[#E04428]" />
                      {LABEL_ESCOPO[f.escopo_entrega] || f.escopo_entrega}
                      {f.escopo_entrega === 'categorias' && ` (${f.categorias.length})`}
                      {f.escopo_entrega === 'pontos_especificos' && ` (${f.pontos_ids.length})`}
                    </span>
                  </div>

                  <div className="text-[11px] text-slate-600 flex flex-wrap gap-3 pt-1">
                    <span>
                      <strong>{f.perguntas.length}</strong> pergunta(s)
                    </span>
                    <span>
                      <strong>{f.total_respostas}</strong> resposta(s)
                    </span>
                    {f.tipo === 'pesquisa' && (
                      <span>
                        <strong>{f.pontos_perfilados}</strong> ponto(s) perfilado(s)
                      </span>
                    )}
                    {f.tipo === 'quiz' && f.media_acertos_pct !== null && (
                      <span>
                        Média acertos: <strong>{f.media_acertos_pct}%</strong>
                      </span>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-slate-200/70 text-xs">
                    <button
                      type="button"
                      onClick={() => abrirRelatorio(f.id)}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#1E2C3E] hover:bg-[#0088CC] text-white font-semibold cursor-pointer"
                    >
                      <BarChart3 className="w-3.5 h-3.5" /> Relatório / Perfis
                    </button>
                    <button
                      type="button"
                      onClick={() => alternarAtivo(f)}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-300 text-slate-700 hover:bg-slate-100 font-semibold cursor-pointer"
                    >
                      <Power className="w-3.5 h-3.5" /> {f.ativo ? 'Pausar' : 'Ativar'}
                    </button>
                    <button
                      type="button"
                      onClick={() => excluirFormulario(f)}
                      className="p-1.5 text-slate-400 hover:text-[#E04428] cursor-pointer ml-auto"
                      title="Excluir"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Criador de Pesquisa / Quiz */}
        <form onSubmit={criarFormulario} className="lg:col-span-7 bg-white rounded-2xl border border-slate-200 p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="font-bold text-sm text-[#1E2C3E]">
                {sub === 'pesquisa' ? 'Nova Pesquisa de Perfil (Anônima LGPD)' : 'Novo Quiz Cultural'}
              </h3>
              <p className="text-xs text-slate-500">
                {sub === 'pesquisa'
                  ? 'Respostas gravadas sem nome/e-mail e vinculadas ao Ponto de Arte para ajudar os anunciantes.'
                  : 'Pontua pela participação (independente dos acertos) e exibe curiosidade cultural ao final.'}
              </p>
            </div>
            <button
              type="button"
              onClick={aplicarModeloPronto}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-amber-50 border border-amber-200 text-amber-900 hover:bg-amber-100 text-xs font-bold cursor-pointer"
            >
              <Sparkles className="w-3.5 h-3.5 text-[#E04428]" /> Carregar modelo pronto
            </button>
          </div>

          <div className="grid sm:grid-cols-3 gap-3">
            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold text-slate-600 mb-1">Título *</label>
              <input
                required
                value={titulo}
                onChange={(e) => setTitulo(e.target.value)}
                placeholder={sub === 'pesquisa' ? 'Ex.: Perfil do Público — Orla e Cultura' : 'Ex.: Quiz Literatura Baiana'}
                className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Pontuação (Ranking)</label>
              <input
                type="number"
                min={0}
                value={pontuacao}
                onChange={(e) => setPontuacao(Number(e.target.value))}
                className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm font-mono font-bold"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">Descrição / Convite ao Jogador</label>
            <input
              value={descricao}
              onChange={(e) => setDescricao(e.target.value)}
              placeholder="Texto curto explicando o objetivo da pesquisa ou quiz"
              className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
            />
          </div>

          {/* Onde disparar (Geolocalização nos Pontos de Arte) */}
          <div className="rounded-xl bg-slate-50 border border-slate-200 p-3.5 space-y-3">
            <label className="block text-xs font-extrabold uppercase text-[#1E2C3E] flex items-center gap-1.5">
              <MapPin className="w-3.5 h-3.5 text-[#E04428]" /> Onde disponibilizar (Pontos de Arte vs. Geral)
            </label>
            <select
              value={escopoEntrega}
              onChange={(e) => setEscopoEntrega(e.target.value as any)}
              className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white text-sm font-medium"
            >
              <option value="todos_pontos_aleatorio">
                Geolocalizado: Todos os Pontos de Arte de {cidade.nome} (dispara após coleta no ponto)
              </option>
              <option value="categorias">
                Geolocalizado: Apenas Categorias específicas de Pontos de Arte
              </option>
              <option value="pontos_especificos">
                Geolocalizado: Pontos de Arte específicos escolhidos abaixo
              </option>
              <option value="geral_app">
                Geral no App (disponível na aba Ranking, sem vínculo a um ponto específico)
              </option>
            </select>

            {escopoEntrega === 'categorias' && (
              <div className="flex flex-wrap gap-2 pt-1">
                {categoriasCidade.map((c) => {
                  const marcado = categoriasSel.includes(c.categoria);
                  return (
                    <button
                      key={c.categoria}
                      type="button"
                      onClick={() =>
                        setCategoriasSel((prev) =>
                          prev.includes(c.categoria) ? prev.filter((x) => x !== c.categoria) : [...prev, c.categoria]
                        )
                      }
                      className={`px-2.5 py-1 rounded-lg text-xs font-semibold border cursor-pointer transition ${
                        marcado
                          ? 'bg-[#0088CC] text-white border-[#0088CC]'
                          : 'bg-white text-slate-700 border-slate-300 hover:border-[#0088CC]'
                      }`}
                    >
                      {c.categoria} ({c.total})
                    </button>
                  );
                })}
              </div>
            )}

            {escopoEntrega === 'pontos_especificos' && (
              <div className="space-y-2 pt-1">
                <input
                  value={buscaPonto}
                  onChange={(e) => setBuscaPonto(e.target.value)}
                  placeholder="Buscar ponto por código, categoria ou bairro (ex.: CuTu, Barra, PTBUS)..."
                  className="w-full px-3 py-1.5 rounded-lg border border-slate-300 bg-white text-xs"
                />
                <div className="text-[11px] text-slate-500">
                  Selecionados: <strong>{pontosSel.length}</strong> ponto(s)
                </div>
                <div className="max-h-40 overflow-y-auto bg-white border border-slate-200 rounded-lg divide-y divide-slate-100">
                  {pontosBuscados.map((p) => {
                    const checked = pontosSel.includes(p.id);
                    return (
                      <label
                        key={p.id}
                        className="flex items-center gap-2 px-3 py-1.5 text-xs hover:bg-slate-50 cursor-pointer"
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() =>
                            setPontosSel((prev) =>
                              prev.includes(p.id) ? prev.filter((x) => x !== p.id) : [...prev, p.id]
                            )
                          }
                        />
                        <span className="font-mono font-semibold text-[#1E2C3E]">{p.descricao}</span>
                        <span className="text-slate-500 truncate">
                          {p.categoria} {p.bairro ? `• ${p.bairro}` : ''}
                        </span>
                      </label>
                    );
                  })}
                </div>
              </div>
            )}
          </div>

          {/* Construtor de Perguntas */}
          <div className="space-y-3 border-t border-slate-200 pt-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-extrabold uppercase text-[#1E2C3E]">
                Perguntas ({perguntas.length})
              </span>
              <button
                type="button"
                onClick={() => setPerguntas((prev) => [...prev, PERGUNTA_VAZIA(prev.length + 1, sub === 'quiz')])}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-sky-50 border border-sky-200 text-[#0088CC] text-xs font-bold cursor-pointer hover:bg-sky-100"
              >
                <Plus className="w-3.5 h-3.5" /> Adicionar Pergunta
              </button>
            </div>

            {perguntas.map((q, qIdx) => (
              <div key={q.id} className="rounded-xl border border-slate-200 p-3.5 bg-slate-50/50 space-y-2.5">
                <div className="flex items-center gap-2">
                  <span className="text-xs font-black text-[#E04428]">#{qIdx + 1}</span>
                  <input
                    required
                    value={q.enunciado}
                    onChange={(e) =>
                      setPerguntas((prev) =>
                        prev.map((item, i) => (i === qIdx ? { ...item, enunciado: e.target.value } : item))
                      )
                    }
                    placeholder="Enunciado da pergunta *"
                    className="flex-1 px-3 py-1.5 rounded-lg border border-slate-300 bg-white text-xs font-medium"
                  />
                  {sub === 'pesquisa' && (
                    <select
                      value={q.tipo_resposta}
                      onChange={(e) =>
                        setPerguntas((prev) =>
                          prev.map((item, i) =>
                            i === qIdx ? { ...item, tipo_resposta: e.target.value as PerguntaForm['tipo_resposta'] } : item
                          )
                        )
                      }
                      className="px-2 py-1.5 rounded-lg border border-slate-300 bg-white text-xs"
                    >
                      <option value="unica">Escolha única</option>
                      <option value="multipla">Múltipla escolha</option>
                      <option value="texto">Texto curto</option>
                    </select>
                  )}
                  {perguntas.length > 1 && (
                    <button
                      type="button"
                      onClick={() => setPerguntas((prev) => prev.filter((_, i) => i !== qIdx))}
                      className="p-1 text-slate-400 hover:text-[#E04428] cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>

                {q.tipo_resposta !== 'texto' && (
                  <div className="pl-5 space-y-1.5">
                    {q.opcoes.map((op, opIdx) => (
                      <div key={opIdx} className="flex items-center gap-2">
                        {sub === 'quiz' && (
                          <input
                            type="radio"
                            name={`correta_${q.id}`}
                            checked={q.correta_idx === opIdx}
                            onChange={() =>
                              setPerguntas((prev) =>
                                prev.map((item, i) => (i === qIdx ? { ...item, correta_idx: opIdx } : item))
                              )
                            }
                            title="Marcar como resposta correta"
                          />
                        )}
                        <input
                          required
                          value={op}
                          onChange={(e) =>
                            setPerguntas((prev) =>
                              prev.map((item, i) =>
                                i === qIdx
                                  ? { ...item, opcoes: item.opcoes.map((o, oi) => (oi === opIdx ? e.target.value : o)) }
                                  : item
                              )
                            )
                          }
                          placeholder={`Alternativa ${opIdx + 1}`}
                          className="flex-1 px-2.5 py-1 rounded-lg border border-slate-300 bg-white text-xs"
                        />
                        {q.opcoes.length > 2 && (
                          <button
                            type="button"
                            onClick={() =>
                              setPerguntas((prev) =>
                                prev.map((item, i) =>
                                  i === qIdx
                                    ? { ...item, opcoes: item.opcoes.filter((_, oi) => oi !== opIdx) }
                                    : item
                                )
                              )
                            }
                            className="text-slate-400 hover:text-[#E04428] cursor-pointer"
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    ))}
                    <button
                      type="button"
                      onClick={() =>
                        setPerguntas((prev) =>
                          prev.map((item, i) => (i === qIdx ? { ...item, opcoes: [...item.opcoes, ''] } : item))
                        )
                      }
                      className="text-[11px] font-bold text-[#0088CC] hover:underline cursor-pointer"
                    >
                      + Adicionar alternativa
                    </button>
                  </div>
                )}

                {sub === 'quiz' && (
                  <div className="pl-5">
                    <input
                      value={q.explicacao}
                      onChange={(e) =>
                        setPerguntas((prev) =>
                          prev.map((item, i) => (i === qIdx ? { ...item, explicacao: e.target.value } : item))
                        )
                      }
                      placeholder="Curiosidade / explicação cultural exibida ao jogador após responder (opcional)"
                      className="w-full px-2.5 py-1.5 rounded-lg border border-amber-200 bg-amber-50/40 text-xs"
                    />
                  </div>
                )}
              </div>
            ))}
          </div>

          <div className="flex justify-end pt-2">
            <button
              type="submit"
              disabled={salvando}
              className="px-6 py-2.5 rounded-xl bg-[#E04428] hover:bg-[#C8381E] disabled:opacity-60 text-white text-sm font-bold cursor-pointer"
            >
              {salvando
                ? 'Salvando...'
                : sub === 'pesquisa'
                ? 'PUBLICAR PESQUISA DE PERFIL'
                : 'PUBLICAR QUIZ CULTURAL'}
            </button>
          </div>
        </form>
      </div>

      {/* Modal de Relatório Estatístico Anônimo por Ponto de Arte */}
      {relatorio && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/55 backdrop-blur-[1px] flex items-center justify-center p-4"
          onClick={() => setRelatorio(null)}
        >
          <div
            className="bg-white rounded-2xl border border-slate-200 shadow-2xl w-full max-w-3xl max-h-[90vh] overflow-y-auto p-6 space-y-5"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3 pb-3 border-b border-slate-200">
              <div>
                <div className="inline-flex items-center gap-1.5 text-[11px] font-bold text-emerald-700 bg-emerald-50 border border-emerald-200 px-2.5 py-0.5 rounded-full mb-1">
                  <ShieldCheck className="w-3.5 h-3.5" /> Relatório 100% Anonimizado (LGPD)
                </div>
                <h3 className="text-lg font-extrabold text-[#1E2C3E]">{relatorio.formulario.titulo}</h3>
                <p className="text-xs text-slate-500">
                  Total geral: <strong>{relatorio.total_respostas_geral}</strong> resposta(s) • Exibindo:{' '}
                  <strong>{relatorio.total_respostas_filtrado}</strong> resposta(s)
                </p>
              </div>
              <button
                type="button"
                onClick={() => setRelatorio(null)}
                className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Filtros por Categoria e por Ponto de Arte específico */}
            {(relatorio.categorias_perfiladas?.length > 0 || relatorio.pontos_perfilados?.length > 0) && (
              <div className="grid sm:grid-cols-2 gap-3 bg-slate-50 border border-slate-200 rounded-xl p-3 text-xs">
                <div>
                  <label className="block font-bold text-slate-600 mb-1">Filtrar por Categoria de Ponto</label>
                  <select
                    value={relatorioCatFiltro}
                    onChange={(e) => abrirRelatorio(relatorio.formulario.id, e.target.value, '')}
                    className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white"
                  >
                    <option value="">Todas as categorias</option>
                    {relatorio.categorias_perfiladas.map((c: any) => (
                      <option key={c.categoria} value={c.categoria}>
                        {c.categoria} ({c.total} resp.)
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-bold text-slate-600 mb-1">Filtrar por Ponto de Arte específico</label>
                  <select
                    value={relatorioPontoFiltro}
                    onChange={(e) => abrirRelatorio(relatorio.formulario.id, '', e.target.value)}
                    className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white"
                  >
                    <option value="">Todos os pontos ({relatorio.pontos_perfilados.length} perfilados)</option>
                    {relatorio.pontos_perfilados.map((p: any) => (
                      <option key={p.ponto_id} value={p.ponto_id}>
                        {p.descricao} {p.bairro ? `(${p.bairro})` : ''} — {p.total} resp. {p.total >= 5 ? '✓ Visível ao Anunciante' : ''}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            )}

            {/* Gráficos por pergunta */}
            <div className="space-y-4">
              {relatorio.perguntas.map((q: any, idx: number) => (
                <div key={q.id} className="rounded-xl border border-slate-200 p-4 space-y-2.5">
                  <div className="font-bold text-sm text-[#1E2C3E]">
                    {idx + 1}. {q.enunciado}{' '}
                    <span className="text-xs font-normal text-slate-400">({q.total_respostas} resp.)</span>
                  </div>
                  {q.tipo_resposta === 'texto' ? (
                    q.textos_anonimos.length === 0 ? (
                      <div className="text-xs text-slate-400">Sem respostas ainda.</div>
                    ) : (
                      <ul className="space-y-1 text-xs text-slate-700 list-disc pl-4">
                        {q.textos_anonimos.map((t: string, ti: number) => (
                          <li key={ti}>{t}</li>
                        ))}
                      </ul>
                    )
                  ) : (
                    <div className="space-y-2">
                      {q.alternativas.map((alt: any) => (
                        <div key={alt.opcao} className="space-y-1 text-xs">
                          <div className="flex justify-between font-medium text-slate-700">
                            <span>{alt.opcao}</span>
                            <span className="font-mono font-bold text-[#1E2C3E]">
                              {alt.votos} ({alt.percentual}%)
                            </span>
                          </div>
                          <div className="w-full h-2.5 bg-slate-100 rounded-full overflow-hidden">
                            <div
                              className="h-full bg-[#0088CC] rounded-full transition-all"
                              style={{ width: `${alt.percentual}%` }}
                            />
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
