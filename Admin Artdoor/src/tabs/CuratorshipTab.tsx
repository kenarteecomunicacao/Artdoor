import React, { useEffect, useState, useCallback } from 'react';
import {
  Palette,
  Plus,
  Lock,
  Sparkles,
  Users,
  BookOpen,
  Trash2,
  Upload,
  CheckCircle2,
  AlertCircle,
  ChevronDown,
  ChevronRight,
  Pencil,
  X,
} from 'lucide-react';
import { api, uploadArquivo } from '../api';
import type { Artista, Cidade, Curador, Linguagem, Mostra, Obra } from '../types';
import { ConfirmModal } from '../components/ConfirmModal';

interface CuratorshipTabProps {
  cidade: Cidade;
  subInicial?: 'mostras' | 'artistas' | 'curadores' | 'linguagens';
  onChanged?: () => void;
}

const OBRA_VAZIA = (idx: number): Obra => ({
  titulo: '',
  subtitulo: '',
  descricao: '',
  dominio_publico: false,
  tipo_midia: 'imagem',
  eh_bonus: idx === 4,
  arquivo_url: '',
});

export const CuratorshipTab: React.FC<CuratorshipTabProps> = ({
  cidade,
  subInicial = 'mostras',
  onChanged,
}) => {
  const [sub, setSub] = useState<'mostras' | 'artistas' | 'curadores' | 'linguagens'>(subInicial);
  const [mostras, setMostras] = useState<Mostra[]>([]);
  const [mostraDetalhe, setMostraDetalhe] = useState<Mostra | null>(null);
  const [linguagens, setLinguagens] = useState<Linguagem[]>([]);
  const [curadores, setCuradores] = useState<Curador[]>([]);
  const [artistas, setArtistas] = useState<Artista[]>([]);
  const [filtroLang, setFiltroLang] = useState('TODAS');

  const [msg, setMsg] = useState('');
  const [erro, setErro] = useState('');
  const [enviandoObraId, setEnviandoObraId] = useState<number | null>(null);
  const [enviandoFormIdx, setEnviandoFormIdx] = useState<number | null>(null);
  const [artistasExpandidos, setArtistasExpandidos] = useState<Record<number, boolean>>({});
  const [deleteInfo, setDeleteInfo] = useState<{ tipo: string; id: number; nome: string } | null>(null);
  const [editandoArtista, setEditandoArtista] = useState<{
    id: number;
    nome_completo: string;
    nome_artistico: string;
    dominio_publico: boolean;
    cidade_origem: string;
    linguagem_id: string;
    minibio: string;
    foto_url: string;
    obras: Obra[];
  } | null>(null);
  const [salvandoEdicao, setSalvandoEdicao] = useState(false);
  const [enviandoFotoEdicao, setEnviandoFotoEdicao] = useState(false);
  const [enviandoObraEdicaoIdx, setEnviandoObraEdicaoIdx] = useState<number | null>(null);

  const todosArtistasExpandidos =
    artistas.length > 0 && artistas.every((a) => Boolean(artistasExpandidos[a.id]));

  function toggleArtista(id: number) {
    setArtistasExpandidos((prev) => ({ ...prev, [id]: !prev[id] }));
  }

  function toggleTodosArtistas() {
    if (todosArtistasExpandidos) {
      setArtistasExpandidos({});
    } else {
      const next: Record<number, boolean> = {};
      for (const a of artistas) next[a.id] = true;
      setArtistasExpandidos(next);
    }
  }

  // Form Nova Mostra
  const [formMostra, setFormMostra] = useState({
    titulo: '',
    codigo: '',
    numero: 2,
    data_inicio: new Date().toISOString().slice(0, 10),
    linguagem_1_id: '',
    linguagem_2_id: '',
    observacoes_linguagem: '',
    curadores: [] as number[],
    total_rodadas: 13,
  });

  // Form Novo Artista + 5 Obras (4 regulares + 1 Obra Bônus)
  const [formArtista, setFormArtista] = useState({
    nome_completo: '',
    nome_artistico: '',
    dominio_publico: false,
    cidade_origem: cidade.nome,
    linguagem_id: '',
    minibio: '',
    foto_url: '',
    mostra_id: '',
  });
  const [obrasForm, setObrasForm] = useState<Obra[]>([0, 1, 2, 3, 4].map(OBRA_VAZIA));

  // Form Curador e Linguagem
  const [formCurador, setFormCurador] = useState({ nome: '', email: '', minibio: '', linguagens: '' });
  const [formLang, setFormLang] = useState({ nome: '', sigla: '', especificacoes: '' });

  const carregar = useCallback(async () => {
    const [ms, ls, cs, arts] = await Promise.all([
      api<Mostra[]>(`/api/cidades/${cidade.id}/mostras`),
      api<Linguagem[]>('/api/linguagens'),
      api<Curador[]>('/api/curadores'),
      api<Artista[]>(`/api/artistas${filtroLang !== 'TODAS' ? `?linguagem_id=${filtroLang}` : ''}`),
    ]);
    setMostras(ms);
    setLinguagens(ls);
    setCuradores(cs);
    setArtistas(arts);

    const ativa = ms.find((m) => m.status === 'ativa') || ms[0];
    if (ativa) {
      const det = await api<Mostra>(`/api/mostras/${ativa.id}`);
      setMostraDetalhe(det);
      setFormArtista((prev) => ({ ...prev, mostra_id: prev.mostra_id || String(ativa.id) }));
    }
  }, [cidade.id, filtroLang]);

  useEffect(() => {
    carregar();
  }, [carregar]);

  async function criarMostra(e: React.FormEvent) {
    e.preventDefault();
    setErro('');
    setMsg('');
    try {
      await api(`/api/cidades/${cidade.id}/mostras`, {
        method: 'POST',
        body: JSON.stringify({
          ...formMostra,
          linguagem_1_id: Number(formMostra.linguagem_1_id),
          linguagem_2_id: formMostra.linguagem_2_id ? Number(formMostra.linguagem_2_id) : null,
        }),
      });
      setMsg(`Mostra criada com ${formMostra.total_rodadas} rodadas semanais geradas automaticamente!`);
      setFormMostra({ ...formMostra, titulo: '', codigo: '' });
      await carregar();
      onChanged?.();
    } catch (err: any) {
      setErro(err.message);
    }
  }

  async function criarArtista(e: React.FormEvent) {
    e.preventDefault();
    setErro('');
    setMsg('');

    const bonusCount = obrasForm.filter((o) => o.eh_bonus).length;
    if (obrasForm.length !== 5) {
      setErro('É obrigatório informar exatamente 5 obras (4 regulares + 1 Obra Bônus).');
      return;
    }
    if (bonusCount !== 1) {
      setErro('Selecione exatamente 1 obra como "Obra Bônus".');
      return;
    }

    try {
      await api('/api/artistas', {
        method: 'POST',
        body: JSON.stringify({
          ...formArtista,
          linguagem_id: Number(formArtista.linguagem_id),
          mostra_id: formArtista.mostra_id ? Number(formArtista.mostra_id) : null,
          obras: obrasForm,
        }),
      });
      setMsg(`Artista "${formArtista.nome_artistico}" e suas 5 obras (4 regulares + 1 Bônus) salvos no B.O.A.!`);
      setFormArtista({
        nome_completo: '',
        nome_artistico: '',
        dominio_publico: false,
        cidade_origem: cidade.nome,
        linguagem_id: '',
        minibio: '',
        foto_url: '',
        mostra_id: formArtista.mostra_id,
      });
      setObrasForm([0, 1, 2, 3, 4].map(OBRA_VAZIA));
      await carregar();
      onChanged?.();
    } catch (err: any) {
      setErro(err.message);
    }
  }

  async function criarCurador(e: React.FormEvent) {
    e.preventDefault();
    setErro('');
    await api('/api/curadores', {
      method: 'POST',
      body: JSON.stringify({
        ...formCurador,
        linguagens: formCurador.linguagens
          .split(',')
          .map((s) => s.trim().toUpperCase())
          .filter(Boolean),
      }),
    });
    setFormCurador({ nome: '', email: '', minibio: '', linguagens: '' });
    setMsg('Curador cadastrado!');
    await carregar();
  }

  async function criarLinguagem(e: React.FormEvent) {
    e.preventDefault();
    setErro('');
    try {
      await api('/api/linguagens', { method: 'POST', body: JSON.stringify(formLang) });
      setFormLang({ nome: '', sigla: '', especificacoes: '' });
      setMsg('Linguagem cadastrada!');
      await carregar();
    } catch (err: any) {
      setErro(err.message);
    }
  }

  async function confirmarDelete() {
    if (!deleteInfo) return;
    await api(`/api/${deleteInfo.tipo}/${deleteInfo.id}`, { method: 'DELETE' });
    setDeleteInfo(null);
    await carregar();
    onChanged?.();
  }

  async function uploadObraArquivo(idx: number, file: File) {
    setErro('');
    setEnviandoFormIdx(idx);
    try {
      const res = await uploadArquivo(file);
      setObrasForm((prev) => prev.map((o, i) => (i === idx ? { ...o, arquivo_url: res.url } : o)));
    } catch (err: any) {
      setErro(err?.message || 'Erro ao enviar arquivo da obra.');
    } finally {
      setEnviandoFormIdx(null);
    }
  }

  async function atualizarMidiaObraExistente(obraId: number, titulo: string, file: File) {
    setErro('');
    setMsg('');
    setEnviandoObraId(obraId);
    try {
      const res = await uploadArquivo(file);
      await api(`/api/obras/${obraId}`, {
        method: 'PATCH',
        body: JSON.stringify({ arquivo_url: res.url }),
      });
      setMsg(`Mídia da obra "${titulo}" atualizada permanentemente no Supabase!`);
      await carregar();
      onChanged?.();
    } catch (err: any) {
      setErro(err?.message || 'Erro ao atualizar mídia da obra.');
    } finally {
      setEnviandoObraId(null);
    }
  }

  function abrirEdicaoArtista(a: Artista) {
    setErro('');
    setMsg('');
    setEditandoArtista({
      id: a.id,
      nome_completo: a.nome_completo || '',
      nome_artistico: a.nome_artistico || '',
      dominio_publico: Boolean(a.dominio_publico),
      cidade_origem: a.cidade_origem || '',
      linguagem_id: String(a.linguagem_id || ''),
      minibio: a.minibio || '',
      foto_url: a.foto_url || '',
      obras: (a.obras || []).map((o) => ({
        ...o,
        eh_bonus: Boolean(o.eh_bonus),
        arquivo_url: o.arquivo_url || '',
      })),
    });
  }

  async function salvarEdicaoArtista(e: React.FormEvent) {
    e.preventDefault();
    if (!editandoArtista) return;
    setErro('');
    setMsg('');

    if (editandoArtista.obras.length > 0) {
      const bonusCount = editandoArtista.obras.filter((o) => Boolean(o.eh_bonus)).length;
      if (bonusCount !== 1) {
        setErro('Selecione exatamente 1 obra como "Obra Bônus".');
        return;
      }
    }

    setSalvandoEdicao(true);
    try {
      await api(`/api/artistas/${editandoArtista.id}`, {
        method: 'PUT',
        body: JSON.stringify({
          nome_completo: editandoArtista.nome_completo,
          nome_artistico: editandoArtista.nome_artistico,
          dominio_publico: editandoArtista.dominio_publico,
          cidade_origem: editandoArtista.cidade_origem,
          linguagem_id: Number(editandoArtista.linguagem_id),
          minibio: editandoArtista.minibio,
          foto_url: editandoArtista.foto_url,
          obras: editandoArtista.obras,
        }),
      });
      setMsg(`Artista "${editandoArtista.nome_artistico}" atualizado com sucesso!`);
      setEditandoArtista(null);
      await carregar();
      onChanged?.();
    } catch (err: any) {
      setErro(err?.message || 'Erro ao salvar alterações do artista.');
    } finally {
      setSalvandoEdicao(false);
    }
  }

  return (
    <div className="space-y-5">
      {/* Sub-navegação */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-[#1E2C3E]">Mostras, Curadoria & B.O.A.</h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Ciclo trimestral de 13 rodadas semanais • Até 2 linguagens por Mostra • 5 obras obrigatórias por artista (4 + 1 Bônus).
          </p>
        </div>
        <div className="inline-flex bg-white border border-slate-200 rounded-xl p-1 gap-1 text-xs font-semibold">
          {(
            [
              ['mostras', 'Mostras & Rodadas'],
              ['artistas', 'Artistas & B.O.A.'],
              ['curadores', 'Curadores'],
              ['linguagens', 'Linguagens'],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              onClick={() => setSub(id)}
              className={`px-3 py-1.5 rounded-lg transition cursor-pointer ${
                sub === id ? 'bg-[#1E2C3E] text-white' : 'text-slate-600 hover:bg-slate-100'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {msg && (
        <div className="flex items-center gap-2 text-xs font-medium text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-xl px-4 py-3">
          <CheckCircle2 className="w-4 h-4" /> {msg}
        </div>
      )}
      {erro && (
        <div className="flex items-center gap-2 text-xs font-medium text-[#E04428] bg-red-50 border border-red-200 rounded-xl px-4 py-3">
          <AlertCircle className="w-4 h-4" /> {erro}
        </div>
      )}

      {/* ABA MOSTRAS */}
      {sub === 'mostras' && (
        <div className="grid lg:grid-cols-5 gap-5">
          <div className="lg:col-span-3 space-y-5">
            {mostraDetalhe && (
              <div className="bg-white rounded-2xl border border-slate-200 border-l-4 border-l-[#E04428] p-5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <span className="text-xs font-bold uppercase text-[#E04428]">MOSTRA ATIVA</span>
                    <h3 className="text-lg font-bold text-[#1E2C3E] flex items-center gap-2 mt-0.5">
                      <span>{mostraDetalhe.codigo}</span>
                      <span title="Código travado após ativação" className="text-slate-400">
                        <Lock className="w-4 h-4" />
                      </span>
                    </h3>
                    <p className="text-xs text-slate-500">{mostraDetalhe.titulo}</p>
                  </div>
                  <div className="flex items-center gap-1.5 text-xs">
                    <span className="px-2.5 py-1 rounded-full bg-slate-100 font-semibold text-slate-700 inline-flex items-center gap-1">
                      <Lock className="w-3 h-3" />
                      {[mostraDetalhe.linguagem_1_sigla, mostraDetalhe.linguagem_2_sigla].filter(Boolean).join(' + ')}
                    </span>
                  </div>
                </div>

                <div className="mt-4">
                  <div className="text-xs font-bold uppercase text-slate-500 mb-2">
                    Rodadas Semanais (segunda a domingo — {mostraDetalhe.rodadas?.length || 0} rodadas)
                  </div>
                  <div className="grid sm:grid-cols-2 md:grid-cols-3 gap-2">
                    {(mostraDetalhe.rodadas || []).map((r) => (
                      <div
                        key={r.id}
                        className={`rounded-xl border px-3 py-2 text-xs ${
                          r.status === 'ativa'
                            ? 'border-[#E04428] bg-red-50/50 text-[#1E2C3E]'
                            : 'border-slate-200 bg-slate-50/60 text-slate-600'
                        }`}
                      >
                        <div className="font-mono font-bold flex items-center justify-between">
                          <span>{r.codigo}</span>
                          {r.status === 'ativa' && (
                            <span className="text-[10px] px-1.5 py-0.5 rounded bg-[#E04428] text-white">ATIVA</span>
                          )}
                        </div>
                        <div className="text-[11px] text-slate-500 mt-0.5">
                          {r.data_inicio} → {r.data_fim}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            )}

            <div className="bg-white rounded-2xl border border-slate-200 p-5">
              <h3 className="font-bold text-sm text-[#1E2C3E] mb-3">Histórico de Mostras ({mostras.length})</h3>
              <div className="divide-y divide-slate-100">
                {mostras.map((m) => (
                  <div key={m.id} className="py-3 flex items-center justify-between gap-3 text-sm">
                    <div>
                      <div className="font-semibold text-[#1E2C3E]">{m.codigo}</div>
                      <div className="text-xs text-slate-500">
                        {m.data_inicio} a {m.data_fim} • {m.total_rodadas} rodadas • {m.total_artistas} artistas
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      <span
                        className={`px-2 py-0.5 rounded-full text-xs font-semibold ${
                          m.status === 'ativa' ? 'bg-emerald-100 text-emerald-800' : 'bg-slate-100 text-slate-600'
                        }`}
                      >
                        {m.status}
                      </span>
                      <button
                        onClick={() => setDeleteInfo({ tipo: 'mostras', id: m.id, nome: m.codigo })}
                        className="p-1 text-slate-400 hover:text-[#E04428] cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* Nova Mostra */}
          <div className="lg:col-span-2 bg-white rounded-2xl border border-slate-200 p-5 h-fit">
            <h3 className="font-bold text-sm text-[#1E2C3E] flex items-center gap-2 mb-4">
              <Plus className="w-4 h-4 text-[#E04428]" />
              Nova Mostra / Curadoria
            </h3>
            <form onSubmit={criarMostra} className="space-y-3">
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">Título *</label>
                <input
                  required
                  value={formMostra.titulo}
                  onChange={(e) => setFormMostra({ ...formMostra, titulo: e.target.value })}
                  placeholder="Ex.: Mostra Inverno Salvador"
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
                />
              </div>
              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">Código *</label>
                  <input
                    required
                    value={formMostra.codigo}
                    onChange={(e) => setFormMostra({ ...formMostra, codigo: e.target.value.toUpperCase() })}
                    placeholder="SSA 02 ABR26 - JUL26"
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs font-mono uppercase"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">Rodadas (semanas)</label>
                  <input
                    type="number"
                    min={1}
                    max={26}
                    value={formMostra.total_rodadas}
                    onChange={(e) => setFormMostra({ ...formMostra, total_rodadas: Number(e.target.value) })}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm font-mono"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">Início (segunda-feira) *</label>
                <input
                  type="date"
                  required
                  value={formMostra.data_inicio}
                  onChange={(e) => setFormMostra({ ...formMostra, data_inicio: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
                />
              </div>
              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">Linguagem 1 *</label>
                  <select
                    required
                    value={formMostra.linguagem_1_id}
                    onChange={(e) => setFormMostra({ ...formMostra, linguagem_1_id: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
                  >
                    <option value="">Selecione...</option>
                    {linguagens.map((l) => (
                      <option key={l.id} value={l.id}>
                        {l.nome} ({l.sigla})
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">Linguagem 2 (máx. 2)</label>
                  <select
                    value={formMostra.linguagem_2_id}
                    onChange={(e) => setFormMostra({ ...formMostra, linguagem_2_id: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
                  >
                    <option value="">Nenhuma</option>
                    {linguagens.map((l) => (
                      <option key={l.id} value={l.id}>
                        {l.nome} ({l.sigla})
                      </option>
                    ))}
                  </select>
                </div>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">Curadores Responsáveis</label>
                <div className="border border-slate-200 rounded-xl p-2.5 max-h-28 overflow-y-auto space-y-1.5">
                  {curadores.map((c) => (
                    <label key={c.id} className="flex items-center gap-2 text-xs cursor-pointer">
                      <input
                        type="checkbox"
                        checked={formMostra.curadores.includes(c.id)}
                        onChange={(e) =>
                          setFormMostra((prev) => ({
                            ...prev,
                            curadores: e.target.checked
                              ? [...prev.curadores, c.id]
                              : prev.curadores.filter((id) => id !== c.id),
                          }))
                        }
                      />
                      <span>{c.nome}</span>
                    </label>
                  ))}
                </div>
              </div>
              <button
                type="submit"
                className="w-full py-2.5 rounded-xl bg-[#E04428] hover:bg-[#C8381E] text-white text-sm font-semibold cursor-pointer"
              >
                CRIAR MOSTRA E GERAR RODADAS
              </button>
            </form>
          </div>
        </div>
      )}

      {/* ABA ARTISTAS & B.O.A. (4 OBRAS REGULARES + 1 OBRA BÔNUS) */}
      {sub === 'artistas' && (
        <div className="grid lg:grid-cols-5 gap-5">
          <div className="lg:col-span-2 bg-white rounded-2xl border border-slate-200 p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="font-bold text-sm text-[#1E2C3E] flex items-center gap-2">
                <Palette className="w-4 h-4 text-[#E04428]" />
                Artistas no B.O.A. ({artistas.length})
              </h3>
              <div className="flex items-center gap-1.5">
                {artistas.length > 0 && (
                  <button
                    type="button"
                    onClick={toggleTodosArtistas}
                    className="text-[11px] font-semibold text-slate-600 hover:text-[#1E2C3E] border border-slate-200 hover:border-slate-300 bg-slate-50 rounded-lg px-2 py-1 cursor-pointer transition"
                  >
                    {todosArtistasExpandidos ? 'Recolher todos' : 'Expandir todos'}
                  </button>
                )}
                <select
                  value={filtroLang}
                  onChange={(e) => setFiltroLang(e.target.value)}
                  className="text-xs border border-slate-300 rounded-lg px-2 py-1"
                >
                  <option value="TODAS">Todas linguagens</option>
                  {linguagens.map((l) => (
                    <option key={l.id} value={l.id}>{l.sigla}</option>
                  ))}
                </select>
              </div>
            </div>

            <div className="space-y-2 max-h-[620px] overflow-y-auto pr-1">
              {artistas.map((a) => {
                const aberto = Boolean(artistasExpandidos[a.id]);
                const totalObras = a.obras.length;
                const comMidia = a.obras.filter((o) => Boolean(o.arquivo_url)).length;
                return (
                  <div key={a.id} className="rounded-xl border border-slate-200 bg-slate-50/50 transition">
                    <div className="flex items-center justify-between gap-2 px-3 py-2.5">
                      <button
                        type="button"
                        onClick={() => toggleArtista(a.id)}
                        className="flex items-center gap-2 min-w-0 flex-1 text-left cursor-pointer group"
                        title={aberto ? 'Recolher obras do artista' : 'Expandir obras do artista'}
                      >
                        <span className="p-0.5 rounded-md text-slate-500 group-hover:bg-slate-200/70 group-hover:text-[#1E2C3E] transition shrink-0">
                          {aberto ? <ChevronDown className="w-4 h-4" /> : <ChevronRight className="w-4 h-4" />}
                        </span>
                        {a.foto_url ? (
                          <img
                            src={a.foto_url}
                            alt={a.nome_artistico}
                            className="w-7 h-7 rounded-full object-cover border border-slate-200 shrink-0 bg-white"
                          />
                        ) : null}
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="font-bold text-sm text-[#1E2C3E] truncate">{a.nome_artistico}</span>
                            <span className="px-1.5 py-0.5 rounded bg-blue-50 text-[#0088CC] text-[10px] font-semibold">
                              {a.linguagem_sigla}
                            </span>
                            <span
                              className={`px-1.5 py-0.5 rounded text-[10px] font-semibold ${
                                comMidia === totalObras && totalObras > 0
                                  ? 'bg-emerald-50 text-emerald-700'
                                  : 'bg-amber-50 text-amber-800'
                              }`}
                            >
                              {comMidia}/{totalObras} mídias
                            </span>
                          </div>
                          {aberto && (
                            <div className="flex flex-wrap items-center gap-1.5 mt-1">
                              {a.nome_completo && a.nome_completo !== a.nome_artistico && (
                                <span className="text-xs text-slate-500">{a.nome_completo} •</span>
                              )}
                              <span className="px-1.5 py-0.5 rounded bg-slate-200/70 text-slate-700 text-[10px]">
                                {a.dominio_publico ? 'Domínio Público' : 'Contemporâneo'}
                              </span>
                            </div>
                          )}
                        </div>
                      </button>
                      <div className="flex items-center gap-0.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => abrirEdicaoArtista(a)}
                          className="p-1 text-slate-400 hover:text-[#0088CC] cursor-pointer"
                          title="Editar artista (foto, minibio e obras)"
                        >
                          <Pencil className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setDeleteInfo({ tipo: 'artistas', id: a.id, nome: a.nome_artistico })}
                          className="p-1 text-slate-400 hover:text-[#E04428] cursor-pointer"
                          title="Excluir artista"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>

                    {aberto && (
                      <ul className="px-3.5 pb-3 pt-2 border-t border-slate-200/70 space-y-1.5 text-xs">
                        {a.obras.map((o, idx) => (
                          <li key={o.id || idx} className="flex items-center justify-between gap-2 text-slate-600">
                            <div className="flex items-center gap-2 min-w-0">
                              {o.arquivo_url ? (
                                <img
                                  src={o.arquivo_url}
                                  alt={o.titulo}
                                  className="w-7 h-7 rounded object-cover border border-slate-200 shrink-0 bg-slate-100"
                                />
                              ) : (
                                <div className="w-7 h-7 rounded border border-dashed border-slate-300 bg-white shrink-0 flex items-center justify-center text-[9px] text-slate-400">
                                  —
                                </div>
                              )}
                              <span className="truncate">
                                {idx + 1}. {o.titulo}
                              </span>
                            </div>
                            <div className="flex items-center gap-1.5 shrink-0">
                              {Boolean(o.eh_bonus) && (
                                <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-amber-100 text-amber-800 text-[10px] font-bold">
                                  <Sparkles className="w-2.5 h-2.5" /> BÔNUS
                                </span>
                              )}
                              {o.id && (
                                <label
                                  title={o.arquivo_url ? 'Trocar imagem/mídia da obra' : 'Enviar imagem/mídia real para esta obra'}
                                  className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-semibold cursor-pointer border transition ${
                                    o.arquivo_url
                                      ? 'bg-emerald-50 border-emerald-200 text-emerald-700 hover:bg-emerald-100'
                                      : 'bg-sky-50 border-sky-200 text-[#0088CC] hover:bg-sky-100'
                                  }`}
                                >
                                  <Upload className="w-2.5 h-2.5" />
                                  <span>
                                    {enviandoObraId === o.id ? 'Enviando...' : o.arquivo_url ? 'Trocar' : 'Enviar mídia'}
                                  </span>
                                  <input
                                    type="file"
                                    accept="image/*,audio/*,video/*"
                                    className="hidden"
                                    disabled={enviandoObraId === o.id}
                                    onChange={(e) => {
                                      const f = e.target.files?.[0];
                                      e.target.value = '';
                                      if (f && o.id) atualizarMidiaObraExistente(o.id, o.titulo, f);
                                    }}
                                  />
                                </label>
                              )}
                            </div>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          {/* Cadastro de Artista + 5 obras obrigatórias */}
          <div className="lg:col-span-3 bg-white rounded-2xl border border-slate-200 p-5">
            <h3 className="font-bold text-sm text-[#1E2C3E] mb-1">Adicionar Artista + 5 Obras (B.O.A.)</h3>
            <p className="text-xs text-slate-500 mb-4">
              Validação automática: exige exatamente 5 obras (4 regulares + 1 Obra Bônus selecionada).
            </p>

            <form onSubmit={criarArtista} className="space-y-4">
              <div className="grid sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">Nome Completo *</label>
                  <input
                    required
                    value={formArtista.nome_completo}
                    onChange={(e) => setFormArtista({ ...formArtista, nome_completo: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">Nome Artístico (exibido no App) *</label>
                  <input
                    required
                    value={formArtista.nome_artistico}
                    onChange={(e) => setFormArtista({ ...formArtista, nome_artistico: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">Linguagem *</label>
                  <select
                    required
                    value={formArtista.linguagem_id}
                    onChange={(e) => setFormArtista({ ...formArtista, linguagem_id: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
                  >
                    <option value="">Selecione...</option>
                    {linguagens.map((l) => (
                      <option key={l.id} value={l.id}>{l.nome} ({l.sigla})</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">Vincular à Mostra</label>
                  <select
                    value={formArtista.mostra_id}
                    onChange={(e) => setFormArtista({ ...formArtista, mostra_id: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
                  >
                    <option value="">Apenas no B.O.A.</option>
                    {mostras.map((m) => (
                      <option key={m.id} value={m.id}>{m.codigo}</option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-4">
                <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={formArtista.dominio_publico}
                    onChange={(e) => setFormArtista({ ...formArtista, dominio_publico: e.target.checked })}
                  />
                  Obras em Domínio Público
                </label>
                <label className="inline-flex items-center gap-1.5 text-xs text-[#0088CC] font-semibold cursor-pointer">
                  <Upload className="w-3.5 h-3.5" />
                  <span>{formArtista.foto_url ? 'Foto enviada ✓' : 'Enviar Foto do Artista'}</span>
                  <input
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={async (e) => {
                      const f = e.target.files?.[0];
                      if (!f) return;
                      const res = await uploadArquivo(f);
                      setFormArtista((prev) => ({ ...prev, foto_url: res.url }));
                    }}
                  />
                </label>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">Minibio (Página do Artista)</label>
                <textarea
                  rows={2}
                  value={formArtista.minibio}
                  onChange={(e) => setFormArtista({ ...formArtista, minibio: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
                />
              </div>

              {/* 5 obras obrigatórias */}
              <div className="border-t border-slate-200 pt-3 space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold uppercase text-[#1E2C3E]">
                    As 5 Obras Obrigatórias (4 regulares + 1 Obra Bônus)
                  </span>
                  <span className="text-xs text-slate-500">
                    Bônus marcada: <strong>{obrasForm.filter((o) => o.eh_bonus).length}/1</strong>
                  </span>
                </div>

                {obrasForm.map((obra, idx) => (
                  <div
                    key={idx}
                    className={`rounded-xl border p-3 grid sm:grid-cols-12 gap-2 items-center ${
                      obra.eh_bonus ? 'border-amber-400 bg-amber-50/40' : 'border-slate-200 bg-slate-50/40'
                    }`}
                  >
                    <div className="sm:col-span-5">
                      <input
                        required
                        value={obra.titulo}
                        onChange={(e) =>
                          setObrasForm((prev) =>
                            prev.map((o, i) => (i === idx ? { ...o, titulo: e.target.value } : o))
                          )
                        }
                        placeholder={`Título da Obra ${idx + 1} *`}
                        className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 text-xs bg-white"
                      />
                    </div>
                    <div className="sm:col-span-3">
                      <select
                        value={obra.tipo_midia}
                        onChange={(e) =>
                          setObrasForm((prev) =>
                            prev.map((o, i) => (i === idx ? { ...o, tipo_midia: e.target.value as Obra['tipo_midia'] } : o))
                          )
                        }
                        className="w-full px-2 py-1.5 rounded-lg border border-slate-300 text-xs bg-white"
                      >
                        <option value="imagem">Imagem / Foto</option>
                        <option value="imagem_com_audio">Imagem + Áudio</option>
                        <option value="audio">Áudio / Música</option>
                        <option value="video">Vídeo (Dança/Teatro)</option>
                      </select>
                    </div>
                    <div className="sm:col-span-2">
                      <label className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#0088CC] cursor-pointer">
                        <Upload className="w-3 h-3" />
                        <span>
                          {enviandoFormIdx === idx ? 'Enviando...' : obra.arquivo_url ? 'Enviado ✓' : 'Arquivo'}
                        </span>
                        <input
                          type="file"
                          accept="image/*,audio/*,video/*"
                          className="hidden"
                          disabled={enviandoFormIdx === idx}
                          onChange={(e) => {
                            const f = e.target.files?.[0];
                            e.target.value = '';
                            if (f) uploadObraArquivo(idx, f);
                          }}
                        />
                      </label>
                    </div>
                    <div className="sm:col-span-2 flex justify-end">
                      <label className="inline-flex items-center gap-1 text-[11px] font-bold text-amber-800 cursor-pointer">
                        <input
                          type="radio"
                          name="obra_bonus"
                          checked={Boolean(obra.eh_bonus)}
                          onChange={() =>
                            setObrasForm((prev) => prev.map((o, i) => ({ ...o, eh_bonus: i === idx })))
                          }
                        />
                        Bônus
                      </label>
                    </div>
                  </div>
                ))}
              </div>

              <div className="flex justify-end">
                <button
                  type="submit"
                  className="px-6 py-2.5 rounded-xl bg-[#E04428] hover:bg-[#C8381E] text-white text-sm font-semibold cursor-pointer"
                >
                  SALVAR ARTISTA E 5 OBRAS
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ABA CURADORES */}
      {sub === 'curadores' && (
        <div className="grid md:grid-cols-2 gap-5">
          <div className="bg-white rounded-2xl border border-slate-200 p-5">
            <h3 className="font-bold text-sm text-[#1E2C3E] flex items-center gap-2 mb-3">
              <Users className="w-4 h-4 text-[#0088CC]" /> Curadores Cadastrados ({curadores.length})
            </h3>
            <div className="divide-y divide-slate-100">
              {curadores.map((c) => (
                <div key={c.id} className="py-3 flex justify-between gap-2">
                  <div>
                    <div className="font-semibold text-sm text-[#1E2C3E]">{c.nome}</div>
                    <div className="text-xs text-slate-500">{c.email} • {(c.linguagens || []).join(', ')}</div>
                    {c.minibio && <p className="text-xs text-slate-600 mt-1">{c.minibio}</p>}
                  </div>
                  <button
                    onClick={() => setDeleteInfo({ tipo: 'curadores', id: c.id, nome: c.nome })}
                    className="p-1 text-slate-400 hover:text-[#E04428] h-fit cursor-pointer"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              ))}
            </div>
          </div>

          <div className="bg-white rounded-2xl border border-slate-200 p-5 h-fit">
            <h3 className="font-bold text-sm text-[#1E2C3E] mb-3">Novo Curador</h3>
            <form onSubmit={criarCurador} className="space-y-3">
              <input
                required
                placeholder="Nome completo *"
                value={formCurador.nome}
                onChange={(e) => setFormCurador({ ...formCurador, nome: e.target.value })}
                className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
              />
              <input
                type="email"
                placeholder="E-mail"
                value={formCurador.email}
                onChange={(e) => setFormCurador({ ...formCurador, email: e.target.value })}
                className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
              />
              <input
                placeholder="Siglas das linguagens (ex.: LIT, ART)"
                value={formCurador.linguagens}
                onChange={(e) => setFormCurador({ ...formCurador, linguagens: e.target.value })}
                className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
              />
              <textarea
                rows={3}
                placeholder="Minibio do curador"
                value={formCurador.minibio}
                onChange={(e) => setFormCurador({ ...formCurador, minibio: e.target.value })}
                className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
              />
              <button
                type="submit"
                className="w-full py-2.5 rounded-xl bg-[#E04428] hover:bg-[#C8381E] text-white text-sm font-semibold cursor-pointer"
              >
                SALVAR CURADOR
              </button>
            </form>
          </div>
        </div>
      )}

      {/* ABA LINGUAGENS */}
      {sub === 'linguagens' && (
        <div className="grid md:grid-cols-2 gap-5">
          <div className="bg-white rounded-2xl border border-slate-200 p-5">
            <h3 className="font-bold text-sm text-[#1E2C3E] flex items-center gap-2 mb-3">
              <BookOpen className="w-4 h-4 text-[#0088CC]" /> Linguagens Artísticas ({linguagens.length})
            </h3>
            <div className="divide-y divide-slate-100">
              {linguagens.map((l) => (
                <div key={l.id} className="py-2.5 flex justify-between gap-2">
                  <div>
                    <div className="font-semibold text-sm text-[#1E2C3E]">
                      {l.nome} <span className="font-mono text-xs text-[#0088CC]">({l.sigla})</span>
                    </div>
                    <div className="text-xs text-slate-500">{l.especificacoes}</div>
                  </div>
                  <button
                    onClick={() => setDeleteInfo({ tipo: 'linguagens', id: l.id, nome: l.nome })}
                    className="p-1 text-slate-400 hover:text-[#E04428] h-fit cursor-pointer"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              ))}
            </div>
          </div>

          <div className="bg-white rounded-2xl border border-slate-200 p-5 h-fit">
            <h3 className="font-bold text-sm text-[#1E2C3E] mb-3">Nova Linguagem</h3>
            <form onSubmit={criarLinguagem} className="space-y-3">
              <input
                required
                placeholder="Nome da Linguagem *"
                value={formLang.nome}
                onChange={(e) => setFormLang({ ...formLang, nome: e.target.value })}
                className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
              />
              <input
                required
                maxLength={6}
                placeholder="Código / Sigla (ex.: HQ, CIR) *"
                value={formLang.sigla}
                onChange={(e) => setFormLang({ ...formLang, sigla: e.target.value.toUpperCase() })}
                className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm font-mono uppercase"
              />
              <textarea
                rows={3}
                placeholder="Especificações da linguagem"
                value={formLang.especificacoes}
                onChange={(e) => setFormLang({ ...formLang, especificacoes: e.target.value })}
                className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
              />
              <button
                type="submit"
                className="w-full py-2.5 rounded-xl bg-[#E04428] hover:bg-[#C8381E] text-white text-sm font-semibold cursor-pointer"
              >
                SALVAR LINGUAGEM
              </button>
            </form>
          </div>
        </div>
      )}

      {/* Modal de Edição de Artista */}
      {editandoArtista && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-[1px] flex items-center justify-center p-4"
          onClick={() => !salvandoEdicao && setEditandoArtista(null)}
        >
          <div
            className="bg-white rounded-2xl border border-slate-200 shadow-2xl w-full max-w-2xl max-h-[90vh] overflow-y-auto p-6"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-2 pb-3 border-b border-slate-200">
              <div>
                <h3 className="font-bold text-base text-[#1E2C3E] flex items-center gap-2">
                  <Pencil className="w-4 h-4 text-[#0088CC]" />
                  Editar Artista — {editandoArtista.nome_artistico}
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Atualize foto de perfil, minibio, dados cadastrais ou obras sem precisar recadastrar.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setEditandoArtista(null)}
                className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-100 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={salvarEdicaoArtista} className="space-y-4 mt-4">
              {/* Foto de Perfil */}
              <div className="flex flex-wrap items-center gap-4 p-3 rounded-xl bg-slate-50 border border-slate-200">
                {editandoArtista.foto_url ? (
                  <img
                    src={editandoArtista.foto_url}
                    alt={editandoArtista.nome_artistico}
                    className="w-16 h-16 rounded-full object-cover border-2 border-white shadow-sm bg-white shrink-0"
                  />
                ) : (
                  <div className="w-16 h-16 rounded-full bg-[#1E2C3E] text-[#F7C631] font-extrabold text-lg flex items-center justify-center shrink-0">
                    {(editandoArtista.nome_artistico || 'A').slice(0, 2).toUpperCase()}
                  </div>
                )}
                <div className="space-y-1.5">
                  <div className="text-xs font-bold text-[#1E2C3E]">Foto de Perfil do Artista</div>
                  <div className="flex flex-wrap items-center gap-2">
                    <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#0088CC] hover:bg-[#0073AD] text-white text-xs font-semibold cursor-pointer transition">
                      <Upload className="w-3.5 h-3.5" />
                      <span>
                        {enviandoFotoEdicao
                          ? 'Enviando foto...'
                          : editandoArtista.foto_url
                          ? 'Trocar foto'
                          : 'Enviar foto'}
                      </span>
                      <input
                        type="file"
                        accept="image/*"
                        className="hidden"
                        disabled={enviandoFotoEdicao}
                        onChange={async (e) => {
                          const f = e.target.files?.[0];
                          e.target.value = '';
                          if (!f) return;
                          setEnviandoFotoEdicao(true);
                          setErro('');
                          try {
                            const res = await uploadArquivo(f);
                            setEditandoArtista((prev) => (prev ? { ...prev, foto_url: res.url } : null));
                          } catch (err: any) {
                            setErro(err?.message || 'Erro ao enviar foto de perfil.');
                          } finally {
                            setEnviandoFotoEdicao(false);
                          }
                        }}
                      />
                    </label>
                    {editandoArtista.foto_url && (
                      <button
                        type="button"
                        onClick={() => setEditandoArtista((prev) => (prev ? { ...prev, foto_url: '' } : null))}
                        className="px-2.5 py-1.5 rounded-lg border border-slate-300 text-xs font-semibold text-slate-600 hover:text-[#E04428] cursor-pointer"
                      >
                        Remover foto
                      </button>
                    )}
                  </div>
                </div>
              </div>

              <div className="grid sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">Nome Completo *</label>
                  <input
                    required
                    value={editandoArtista.nome_completo}
                    onChange={(e) =>
                      setEditandoArtista((prev) => (prev ? { ...prev, nome_completo: e.target.value } : null))
                    }
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">Nome Artístico *</label>
                  <input
                    required
                    value={editandoArtista.nome_artistico}
                    onChange={(e) =>
                      setEditandoArtista((prev) => (prev ? { ...prev, nome_artistico: e.target.value } : null))
                    }
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">Linguagem *</label>
                  <select
                    required
                    value={editandoArtista.linguagem_id}
                    onChange={(e) =>
                      setEditandoArtista((prev) => (prev ? { ...prev, linguagem_id: e.target.value } : null))
                    }
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
                  >
                    {linguagens.map((l) => (
                      <option key={l.id} value={l.id}>
                        {l.nome} ({l.sigla})
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">Cidade de Origem</label>
                  <input
                    value={editandoArtista.cidade_origem}
                    onChange={(e) =>
                      setEditandoArtista((prev) => (prev ? { ...prev, cidade_origem: e.target.value } : null))
                    }
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
                  />
                </div>
              </div>

              <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={editandoArtista.dominio_publico}
                  onChange={(e) =>
                    setEditandoArtista((prev) => (prev ? { ...prev, dominio_publico: e.target.checked } : null))
                  }
                />
                Obras em Domínio Público
              </label>

              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">Minibio (Página do Artista)</label>
                <textarea
                  rows={4}
                  value={editandoArtista.minibio}
                  onChange={(e) =>
                    setEditandoArtista((prev) => (prev ? { ...prev, minibio: e.target.value } : null))
                  }
                  placeholder="Escreva a biografia do artista exibida no App e no link compartilhado..."
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
                />
              </div>

              {/* Obras do artista */}
              {editandoArtista.obras.length > 0 && (
                <div className="border-t border-slate-200 pt-3 space-y-2">
                  <div className="text-xs font-bold uppercase text-[#1E2C3E]">
                    Obras do Artista ({editandoArtista.obras.length})
                  </div>
                  {editandoArtista.obras.map((obra, idx) => (
                    <div
                      key={obra.id || idx}
                      className={`rounded-xl border p-2.5 grid sm:grid-cols-12 gap-2 items-center ${
                        obra.eh_bonus ? 'border-amber-400 bg-amber-50/40' : 'border-slate-200 bg-slate-50/40'
                      }`}
                    >
                      <div className="sm:col-span-5">
                        <input
                          required
                          value={obra.titulo}
                          onChange={(e) =>
                            setEditandoArtista((prev) =>
                              prev
                                ? {
                                    ...prev,
                                    obras: prev.obras.map((o, i) => (i === idx ? { ...o, titulo: e.target.value } : o)),
                                  }
                                : null
                            )
                          }
                          className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 text-xs bg-white"
                        />
                      </div>
                      <div className="sm:col-span-3">
                        <select
                          value={obra.tipo_midia}
                          onChange={(e) =>
                            setEditandoArtista((prev) =>
                              prev
                                ? {
                                    ...prev,
                                    obras: prev.obras.map((o, i) =>
                                      i === idx ? { ...o, tipo_midia: e.target.value as Obra['tipo_midia'] } : o
                                    ),
                                  }
                                : null
                            )
                          }
                          className="w-full px-2 py-1.5 rounded-lg border border-slate-300 text-xs bg-white"
                        >
                          <option value="imagem">Imagem / Foto</option>
                          <option value="imagem_com_audio">Imagem + Áudio</option>
                          <option value="audio">Áudio / Música</option>
                          <option value="video">Vídeo</option>
                        </select>
                      </div>
                      <div className="sm:col-span-2">
                        <label className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#0088CC] cursor-pointer">
                          <Upload className="w-3 h-3" />
                          <span>
                            {enviandoObraEdicaoIdx === idx
                              ? 'Enviando...'
                              : obra.arquivo_url
                              ? 'Trocar ✓'
                              : 'Arquivo'}
                          </span>
                          <input
                            type="file"
                            accept="image/*,audio/*,video/*"
                            className="hidden"
                            disabled={enviandoObraEdicaoIdx === idx}
                            onChange={async (e) => {
                              const f = e.target.files?.[0];
                              e.target.value = '';
                              if (!f) return;
                              setEnviandoObraEdicaoIdx(idx);
                              try {
                                const res = await uploadArquivo(f);
                                setEditandoArtista((prev) =>
                                  prev
                                    ? {
                                        ...prev,
                                        obras: prev.obras.map((o, i) =>
                                          i === idx ? { ...o, arquivo_url: res.url } : o
                                        ),
                                      }
                                    : null
                                );
                              } catch (err: any) {
                                setErro(err?.message || 'Erro ao enviar mídia da obra.');
                              } finally {
                                setEnviandoObraEdicaoIdx(null);
                              }
                            }}
                          />
                        </label>
                      </div>
                      <div className="sm:col-span-2 flex justify-end">
                        <label className="inline-flex items-center gap-1 text-[11px] font-bold text-amber-800 cursor-pointer">
                          <input
                            type="radio"
                            name="obra_bonus_edicao"
                            checked={Boolean(obra.eh_bonus)}
                            onChange={() =>
                              setEditandoArtista((prev) =>
                                prev
                                  ? {
                                      ...prev,
                                      obras: prev.obras.map((o, i) => ({ ...o, eh_bonus: i === idx })),
                                    }
                                  : null
                              )
                            }
                          />
                          Bônus
                        </label>
                      </div>
                    </div>
                  ))}
                </div>
              )}

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() => setEditandoArtista(null)}
                  disabled={salvandoEdicao}
                  className="px-4 py-2 rounded-xl border border-slate-300 text-slate-700 text-xs font-semibold hover:bg-slate-50 cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={salvandoEdicao || enviandoFotoEdicao}
                  className="px-5 py-2 rounded-xl bg-[#E04428] hover:bg-[#C8381E] disabled:opacity-60 text-white text-xs font-bold cursor-pointer"
                >
                  {salvandoEdicao ? 'Salvando...' : 'SALVAR ALTERAÇÕES'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <ConfirmModal
        open={Boolean(deleteInfo)}
        titulo="Confirmar Exclusão"
        mensagem={`Tem certeza que deseja excluir "${deleteInfo?.nome}"? Esta ação não pode ser desfeita.`}
        onConfirm={confirmarDelete}
        onCancel={() => setDeleteInfo(null)}
      />
    </div>
  );
};
