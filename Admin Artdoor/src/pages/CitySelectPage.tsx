import React, { useEffect, useState } from 'react';
import { MapPin, Plus, Trash2, LogOut, ArrowRight, Globe2, Building2 } from 'lucide-react';
import { api } from '../api';
import type { Cidade, UsuarioAdmin } from '../types';
import { ConfirmModal } from '../components/ConfirmModal';

interface CitySelectPageProps {
  usuario: UsuarioAdmin;
  onSelectCidade: (cidade: Cidade) => void;
  onLogout: () => void;
}

export const CitySelectPage: React.FC<CitySelectPageProps> = ({ usuario, onSelectCidade, onLogout }) => {
  const [cidades, setCidades] = useState<Cidade[]>([]);
  const [loading, setLoading] = useState(true);
  const [criando, setCriando] = useState(false);
  const [erro, setErro] = useState('');
  const [deleteTarget, setDeleteTarget] = useState<Cidade | null>(null);

  const [form, setForm] = useState({
    nome: '',
    codigo: '',
    uf: '',
    pais: 'Brasil',
    continente: 'América do Sul',
    municipios_contiguos: '',
    extensao_territorial: '',
    populacao: '',
    inicio_operacao: new Date().toISOString().slice(0, 10),
  });

  async function carregar() {
    setLoading(true);
    try {
      const lista = await api<Cidade[]>('/api/cidades');
      setCidades(lista);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    carregar();
  }, []);

  async function handleCriar(e: React.FormEvent) {
    e.preventDefault();
    setErro('');
    try {
      const nova = await api<Cidade>('/api/cidades', {
        method: 'POST',
        body: JSON.stringify(form),
      });
      setCriando(false);
      setForm({
        nome: '',
        codigo: '',
        uf: '',
        pais: 'Brasil',
        continente: 'América do Sul',
        municipios_contiguos: '',
        extensao_territorial: '',
        populacao: '',
        inicio_operacao: new Date().toISOString().slice(0, 10),
      });
      await carregar();
      onSelectCidade(nova);
    } catch (err: any) {
      setErro(err.message);
    }
  }

  async function confirmarExclusao() {
    if (!deleteTarget) return;
    await api(`/api/cidades/${deleteTarget.id}`, { method: 'DELETE' });
    setDeleteTarget(null);
    await carregar();
  }

  return (
    <div className="min-h-screen bg-[#F4F6F9] flex flex-col">
      {/* Header */}
      <header className="bg-[#1E2C3E] text-white px-6 py-4 shadow-sm">
        <div className="max-w-6xl mx-auto flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <img src="/logo-color.png" alt="Artdoor" className="h-9 w-auto bg-white rounded-lg p-1" />
            <div>
              <div className="font-bold tracking-tight text-lg leading-none">Artdoor Admin</div>
              <div className="text-xs text-slate-300 mt-0.5">Mídia com responsabilidade cultural • KEN</div>
            </div>
          </div>
          <div className="flex items-center gap-4 text-sm">
            <span className="text-slate-300 hidden sm:inline">Olá, <strong className="text-white">{usuario.nome}</strong></span>
            <button
              onClick={onLogout}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-xs font-medium transition cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5" />
              Sair
            </button>
          </div>
        </div>
      </header>

      <main className="max-w-6xl w-full mx-auto px-6 py-10 flex-1">
        {!criando ? (
          <>
            <div className="flex flex-wrap items-end justify-between gap-4 mb-8">
              <div>
                <h1 className="text-2xl font-bold text-[#1E2C3E]">Selecione a Cidade</h1>
                <p className="text-sm text-slate-500 mt-1">
                  Exibindo apenas cidades já cadastradas no ArtDoor (conurbações ativas).
                </p>
              </div>
              <button
                onClick={() => setCriando(true)}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#E04428] hover:bg-[#C8381E] text-white font-semibold text-sm shadow-sm transition cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                Adicionar Nova Cidade (+)
              </button>
            </div>

            {loading ? (
              <div className="text-sm text-slate-500 py-12 text-center">Carregando cidades...</div>
            ) : cidades.length === 0 ? (
              <div className="bg-white rounded-2xl border border-slate-200 p-12 text-center">
                <Globe2 className="w-10 h-10 text-slate-300 mx-auto mb-3" />
                <p className="text-slate-600 font-medium">Nenhuma cidade cadastrada ainda.</p>
                <button
                  onClick={() => setCriando(true)}
                  className="mt-4 px-5 py-2.5 rounded-xl bg-[#0088CC] text-white text-sm font-semibold cursor-pointer"
                >
                  Cadastrar primeira cidade
                </button>
              </div>
            ) : (
              <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-5">
                {cidades.map((c) => (
                  <div
                    key={c.id}
                    className="bg-white rounded-2xl border border-slate-200 shadow-xs hover:shadow-md hover:border-[#0088CC]/50 transition p-5 flex flex-col justify-between group"
                  >
                    <div>
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex items-center gap-2.5">
                          <div className="w-10 h-10 rounded-xl bg-[#E04428]/10 text-[#E04428] flex items-center justify-center shrink-0">
                            <MapPin className="w-5 h-5" />
                          </div>
                          <div>
                            <div className="flex items-center gap-2">
                              <h2 className="font-bold text-lg text-[#1E2C3E] leading-tight">{c.nome}</h2>
                              <span className="px-2 py-0.5 rounded-md bg-slate-100 text-slate-600 text-xs font-mono font-semibold">
                                {c.codigo}
                              </span>
                            </div>
                            <p className="text-xs text-slate-500 mt-0.5">
                              {[c.uf, c.pais].filter(Boolean).join(' • ')}
                            </p>
                          </div>
                        </div>
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            setDeleteTarget(c);
                          }}
                          title="Excluir cidade"
                          className="p-1.5 rounded-lg text-slate-400 hover:text-[#E04428] hover:bg-red-50 transition cursor-pointer"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>

                      <div className="grid grid-cols-3 gap-2 mt-5 pt-4 border-t border-slate-100 text-center">
                        <div className="bg-slate-50 rounded-xl py-2 px-1">
                          <div className="text-base font-bold text-[#1E2C3E]">{c.total_pontos ?? 0}</div>
                          <div className="text-[11px] text-slate-500">Pontos</div>
                        </div>
                        <div className="bg-slate-50 rounded-xl py-2 px-1">
                          <div className="text-base font-bold text-[#1E2C3E]">{c.total_grupos ?? 0}</div>
                          <div className="text-[11px] text-slate-500">Grupos</div>
                        </div>
                        <div className="bg-slate-50 rounded-xl py-2 px-1">
                          <div className="text-base font-bold text-[#1E2C3E]">{c.total_mostras ?? 0}</div>
                          <div className="text-[11px] text-slate-500">Mostras</div>
                        </div>
                      </div>
                    </div>

                    <button
                      onClick={() => onSelectCidade(c)}
                      className="mt-5 w-full py-2.5 px-4 rounded-xl bg-[#1E2C3E] group-hover:bg-[#0088CC] text-white text-sm font-semibold flex items-center justify-center gap-2 transition cursor-pointer"
                    >
                      <span>Acessar Cidade</span>
                      <ArrowRight className="w-4 h-4" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </>
        ) : (
          <div className="max-w-3xl mx-auto bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
            <div className="bg-[#1E2C3E] text-white px-6 py-4 flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <Building2 className="w-5 h-5 text-[#E04428]" />
                <h2 className="font-bold text-lg">NOVA CIDADE</h2>
              </div>
              <button
                onClick={() => setCriando(false)}
                className="text-xs text-slate-300 hover:text-white cursor-pointer"
              >
                Voltar à lista
              </button>
            </div>

            <form onSubmit={handleCriar} className="p-6 space-y-5">
              <div className="grid sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-bold uppercase text-slate-600 mb-1">Nome *</label>
                  <input
                    required
                    value={form.nome}
                    onChange={(e) => setForm({ ...form, nome: e.target.value })}
                    placeholder="Ex.: Salvador, São Paulo, Tóquio"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm focus:border-[#0088CC] outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold uppercase text-slate-600 mb-1">Código *</label>
                  <input
                    required
                    maxLength={8}
                    value={form.codigo}
                    onChange={(e) => setForm({ ...form, codigo: e.target.value.toUpperCase() })}
                    placeholder="Ex.: SSA, SPO, TYO"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm font-mono uppercase focus:border-[#0088CC] outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold uppercase text-slate-600 mb-1">UF (facultativo)</label>
                  <input
                    value={form.uf}
                    onChange={(e) => setForm({ ...form, uf: e.target.value.toUpperCase() })}
                    placeholder="Ex.: BA, SP (vazio p/ exterior)"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm focus:border-[#0088CC] outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold uppercase text-slate-600 mb-1">País</label>
                  <input
                    value={form.pais}
                    onChange={(e) => setForm({ ...form, pais: e.target.value })}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm focus:border-[#0088CC] outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold uppercase text-slate-600 mb-1">Continente</label>
                  <input
                    value={form.continente}
                    onChange={(e) => setForm({ ...form, continente: e.target.value })}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm focus:border-[#0088CC] outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold uppercase text-slate-600 mb-1">Início da Operação</label>
                  <input
                    type="date"
                    value={form.inicio_operacao}
                    onChange={(e) => setForm({ ...form, inicio_operacao: e.target.value })}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm focus:border-[#0088CC] outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold uppercase text-slate-600 mb-1">Extensão Territorial</label>
                  <input
                    value={form.extensao_territorial}
                    onChange={(e) => setForm({ ...form, extensao_territorial: e.target.value })}
                    placeholder="Ex.: 4.375 km²"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm focus:border-[#0088CC] outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold uppercase text-slate-600 mb-1">População</label>
                  <input
                    value={form.populacao}
                    onChange={(e) => setForm({ ...form, populacao: e.target.value })}
                    placeholder="Ex.: 3.919.864 hab."
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm focus:border-[#0088CC] outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold uppercase text-slate-600 mb-1">
                  Municípios Contíguos (conurbação)
                </label>
                <textarea
                  rows={2}
                  value={form.municipios_contiguos}
                  onChange={(e) => setForm({ ...form, municipios_contiguos: e.target.value })}
                  placeholder="Ex.: Salvador, Lauro de Freitas, Simões Filho, Vera Cruz..."
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm focus:border-[#0088CC] outline-none"
                />
              </div>

              {erro && (
                <div className="text-xs font-medium text-[#E04428] bg-red-50 border border-red-200 rounded-xl px-3.5 py-2.5">
                  {erro}
                </div>
              )}

              <div className="flex justify-end gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setCriando(false)}
                  className="px-4 py-2.5 rounded-xl border border-slate-300 text-sm font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="px-6 py-2.5 rounded-xl bg-[#E04428] hover:bg-[#C8381E] text-white text-sm font-semibold cursor-pointer"
                >
                  SALVAR CIDADE
                </button>
              </div>
            </form>
          </div>
        )}
      </main>

      <ConfirmModal
        open={Boolean(deleteTarget)}
        titulo="Excluir Cidade"
        mensagem={`Tem certeza que deseja excluir "${deleteTarget?.nome}"? Todos os pontos, grupos e Mostras vinculados a ela também serão removidos permanentemente.`}
        onConfirm={confirmarExclusao}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
};
