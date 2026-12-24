import React, { useEffect, useState, useCallback } from 'react';
import { Upload, Search, Sliders, Edit3, Trash2, MapPin, X, CheckCircle2 } from 'lucide-react';
import { api } from '../api';
import type { Cidade, GrupoPontos, ImportacaoPontos, Ponto } from '../types';
import { PointsMap, corCategoria } from '../components/PointsMap';
import { ConfirmModal } from '../components/ConfirmModal';

interface PointsTabProps {
  cidade: Cidade;
  abrirImportacaoInicial?: boolean;
  onChanged?: () => void;
}

export const PointsTab: React.FC<PointsTabProps> = ({ cidade, abrirImportacaoInicial = false, onChanged }) => {
  const [pontos, setPontos] = useState<Ponto[]>([]);
  const [total, setTotal] = useState(0);
  const [categorias, setCategorias] = useState<Array<{ categoria: string; total: number }>>([]);
  const [grupos, setGrupos] = useState<GrupoPontos[]>([]);
  const [importacoes, setImportacoes] = useState<ImportacaoPontos[]>([]);

  const [busca, setBusca] = useState('');
  const [categoria, setCategoria] = useState('TODAS');
  const [grupoFiltro, setGrupoFiltro] = useState('TODOS');
  const [loading, setLoading] = useState(true);

  const [modalImport, setModalImport] = useState(abrirImportacaoInicial);
  const [impNome, setImpNome] = useState('');
  const [impBairro, setImpBairro] = useState('');
  const [impFile, setImpFile] = useState<File | null>(null);
  const [impMsg, setImpMsg] = useState('');
  const [impLoading, setImpLoading] = useState(false);

  const [raioGlobal, setRaioGlobal] = useState('50');
  const [raioMsg, setRaioMsg] = useState('');

  const [editando, setEditando] = useState<Ponto | null>(null);
  const [pontoMapa, setPontoMapa] = useState<Ponto | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Ponto | null>(null);

  const carregar = useCallback(async () => {
    setLoading(true);
    try {
      const qs = new URLSearchParams({
        busca,
        categoria,
        grupo_id: grupoFiltro,
        limite: '3000',
      });
      const [resPontos, resGrupos, resImp] = await Promise.all([
        api<{ total: number; itens: Ponto[]; categorias: Array<{ categoria: string; total: number }> }>(
          `/api/cidades/${cidade.id}/pontos?${qs.toString()}`
        ),
        api<GrupoPontos[]>(`/api/cidades/${cidade.id}/grupos`),
        api<ImportacaoPontos[]>(`/api/cidades/${cidade.id}/importacoes`),
      ]);
      setPontos(resPontos.itens);
      setTotal(resPontos.total);
      setCategorias(resPontos.categorias);
      setGrupos(resGrupos);
      setImportacoes(resImp);
    } finally {
      setLoading(false);
    }
  }, [cidade.id, busca, categoria, grupoFiltro]);

  useEffect(() => {
    carregar();
  }, [carregar]);

  async function handleImportar(e: React.FormEvent) {
    e.preventDefault();
    if (!impFile) {
      setImpMsg('Selecione um arquivo .kml ou .geojson.');
      return;
    }
    setImpLoading(true);
    setImpMsg('');
    try {
      const fd = new FormData();
      fd.append('arquivo', impFile);
      fd.append('nome', impNome || impFile.name);
      fd.append('bairro', impBairro);
      const res = await api<{ total_importado: number }>(`/api/cidades/${cidade.id}/importacoes`, {
        method: 'POST',
        body: fd,
      });
      setModalImport(false);
      setImpNome('');
      setImpBairro('');
      setImpFile(null);
      await carregar();
      onChanged?.();
      setRaioMsg(`${res.total_importado} pontos importados com sucesso!`);
    } catch (err: any) {
      setImpMsg(err.message);
    } finally {
      setImpLoading(false);
    }
  }

  async function aplicarRaioGlobal() {
    const res = await api<{ atualizados: number; raio_metros: number }>(
      `/api/cidades/${cidade.id}/pontos/raio-global`,
      { method: 'POST', body: JSON.stringify({ raio_metros: Number(raioGlobal) }) }
    );
    setRaioMsg(`Raio de ${res.raio_metros}m aplicado a ${res.atualizados} pontos.`);
    await carregar();
  }

  async function salvarEdicaoPonto(e: React.FormEvent) {
    e.preventDefault();
    if (!editando) return;
    await api(`/api/pontos/${editando.id}`, {
      method: 'PUT',
      body: JSON.stringify(editando),
    });
    setEditando(null);
    setPontoMapa(null);
    await carregar();
    onChanged?.();
  }

  async function excluirPonto() {
    if (!deleteTarget) return;
    await api(`/api/pontos/${deleteTarget.id}`, { method: 'DELETE' });
    setDeleteTarget(null);
    await carregar();
    onChanged?.();
  }

  return (
    <div className="space-y-5">
      {/* Barra superior */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-[#1E2C3E]">Pontos de Arte & Mapa Interativo</h2>
          <p className="text-xs text-slate-500 mt-0.5">
            {total} pontos encontrados em {cidade.nome} • Clique em qualquer ponto no mapa para visualizar seu raio de coleta.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          <div className="flex items-center gap-1.5 bg-white border border-slate-200 rounded-xl px-3 py-1.5 text-xs">
            <Sliders className="w-3.5 h-3.5 text-slate-400" />
            <span className="text-slate-600">Raio global (m):</span>
            <input
              type="number"
              min={5}
              max={500}
              value={raioGlobal}
              onChange={(e) => setRaioGlobal(e.target.value)}
              className="w-14 px-1.5 py-0.5 border border-slate-300 rounded-md text-center font-mono"
            />
            <button
              onClick={aplicarRaioGlobal}
              className="px-2.5 py-1 rounded-lg bg-[#1E2C3E] text-white font-semibold hover:bg-[#0088CC] cursor-pointer"
            >
              Aplicar
            </button>
          </div>

          <button
            onClick={() => setModalImport(true)}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[#0088CC] hover:bg-[#0074AD] text-white text-sm font-semibold shadow-xs cursor-pointer"
          >
            <Upload className="w-4 h-4" />
            Importar .KML / .GeoJSON (+)
          </button>
        </div>
      </div>

      {raioMsg && (
        <div className="flex items-center justify-between bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-medium px-4 py-2.5 rounded-xl">
          <span className="flex items-center gap-2"><CheckCircle2 className="w-4 h-4" /> {raioMsg}</span>
          <button onClick={() => setRaioMsg('')} className="cursor-pointer"><X className="w-4 h-4" /></button>
        </div>
      )}

      {/* Filtros */}
      <div className="bg-white rounded-2xl border border-slate-200 p-4 grid sm:grid-cols-3 gap-3">
        <div className="relative">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            value={busca}
            onChange={(e) => setBusca(e.target.value)}
            placeholder="Buscar por código, nome ou bairro..."
            className="w-full pl-9 pr-3 py-2 rounded-xl border border-slate-300 text-sm outline-none focus:border-[#0088CC]"
          />
        </div>
        <select
          value={categoria}
          onChange={(e) => setCategoria(e.target.value)}
          className="px-3 py-2 rounded-xl border border-slate-300 text-sm outline-none focus:border-[#0088CC]"
        >
          <option value="TODAS">Todas as camadas / categorias ({categorias.length})</option>
          {categorias.map((c) => (
            <option key={c.categoria} value={c.categoria}>
              {c.categoria} ({c.total})
            </option>
          ))}
        </select>
        <select
          value={grupoFiltro}
          onChange={(e) => setGrupoFiltro(e.target.value)}
          className="px-3 py-2 rounded-xl border border-slate-300 text-sm outline-none focus:border-[#0088CC]"
        >
          <option value="TODOS">Todos os Grupos de Pontos</option>
          <option value="SEM_GRUPO">Apenas pontos sem grupo</option>
          {grupos.map((g) => (
            <option key={g.id} value={String(g.id)}>
              Grupo {g.nome} ({g.total_pontos} pts)
            </option>
          ))}
        </select>
      </div>

      {/* Mapa Interativo */}
      <div className="bg-white rounded-2xl border border-slate-200 p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="flex flex-wrap items-center gap-2">
            {categorias.slice(0, 6).map((c) => (
              <button
                key={c.categoria}
                onClick={() => setCategoria(categoria === c.categoria ? 'TODAS' : c.categoria)}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full border text-xs transition cursor-pointer ${
                  categoria === c.categoria
                    ? 'border-[#1E2C3E] bg-[#1E2C3E] text-white'
                    : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100'
                }`}
              >
                <span
                  className="w-2.5 h-2.5 rounded-full shrink-0"
                  style={{ backgroundColor: corCategoria(c.categoria) }}
                />
                <span className="truncate max-w-[160px]">{c.categoria}</span>
                <span className="opacity-70">({c.total})</span>
              </button>
            ))}
          </div>
          {pontoMapa && (
            <button
              onClick={() => setPontoMapa(null)}
              className="text-[#0088CC] font-semibold hover:underline cursor-pointer"
            >
              Ver cidade inteira
            </button>
          )}
        </div>

        <PointsMap
          pontos={pontos}
          pontoSelecionado={pontoMapa}
          onSelectPonto={(p) => {
            setPontoMapa(p);
            setEditando(p);
          }}
        />
      </div>

      {/* Tabela de pontos (primeiros 100 filtrados para navegação rápida) */}
      <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-100 flex items-center justify-between">
          <h3 className="font-bold text-sm text-[#1E2C3E]">
            Lista de Pontos ({loading ? '...' : `${Math.min(pontos.length, 100)} de ${total}`})
          </h3>
          {importacoes.length > 0 && (
            <span className="text-xs text-slate-500">
              Última importação: <strong>{importacoes[0].nome_arquivo}</strong> ({importacoes[0].total_pontos} pts)
            </span>
          )}
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-slate-50 text-xs uppercase text-slate-500 border-b border-slate-200">
              <tr>
                <th className="px-4 py-3">Descrição</th>
                <th className="px-4 py-3">Camada / Categoria</th>
                <th className="px-4 py-3">Bairro</th>
                <th className="px-4 py-3">Grupo</th>
                <th className="px-4 py-3">Raio</th>
                <th className="px-4 py-3">Valor</th>
                <th className="px-4 py-3 text-right">Ações</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {pontos.slice(0, 100).map((p) => (
                <tr key={p.id} className="hover:bg-slate-50/80">
                  <td className="px-4 py-2.5 font-medium text-[#1E2C3E] whitespace-nowrap">
                    <button
                      onClick={() => setPontoMapa(p)}
                      className="inline-flex items-center gap-1.5 hover:text-[#0088CC] cursor-pointer"
                    >
                      <MapPin className="w-3.5 h-3.5 text-[#E04428]" />
                      {p.descricao}
                    </button>
                  </td>
                  <td className="px-4 py-2.5 text-xs text-slate-600">
                    <span className="inline-flex items-center gap-1.5">
                      <span
                        className="w-2 h-2 rounded-full"
                        style={{ backgroundColor: corCategoria(p.categoria || 'Geral') }}
                      />
                      {p.categoria}
                    </span>
                  </td>
                  <td className="px-4 py-2.5 text-xs text-slate-500">{p.bairro || '—'}</td>
                  <td className="px-4 py-2.5 text-xs font-mono">
                    {p.grupo_nome ? (
                      <span className="px-2 py-0.5 rounded-md bg-blue-50 text-[#0088CC] font-semibold">
                        {p.grupo_nome}
                      </span>
                    ) : (
                      <span className="text-slate-400">Sem grupo</span>
                    )}
                  </td>
                  <td className="px-4 py-2.5 text-xs font-mono">{p.raio_metros}m</td>
                  <td className="px-4 py-2.5 text-xs font-mono">R$ {Number(p.valor_reais).toFixed(2)}</td>
                  <td className="px-4 py-2.5 text-right whitespace-nowrap">
                    <button
                      onClick={() => {
                        setPontoMapa(p);
                        setEditando(p);
                      }}
                      className="p-1.5 rounded-lg text-slate-500 hover:text-[#0088CC] hover:bg-blue-50 cursor-pointer"
                      title="Modificar ponto"
                    >
                      <Edit3 className="w-4 h-4" />
                    </button>
                    <button
                      onClick={() => setDeleteTarget(p)}
                      className="p-1.5 rounded-lg text-slate-500 hover:text-[#E04428] hover:bg-red-50 cursor-pointer"
                      title="Excluir ponto"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Modal Importação KML/GeoJSON */}
      {modalImport && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <div className="bg-white rounded-2xl shadow-xl max-w-lg w-full overflow-hidden">
            <div className="bg-[#1E2C3E] text-white px-5 py-4 flex items-center justify-between">
              <h3 className="font-bold">Nova Importação de Pontos (.KML ou .GeoJSON)</h3>
              <button onClick={() => setModalImport(false)} className="text-slate-300 hover:text-white cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleImportar} className="p-5 space-y-4">
              <div>
                <label className="block text-xs font-bold uppercase text-slate-600 mb-1">Nome da Importação</label>
                <input
                  value={impNome}
                  onChange={(e) => setImpNome(e.target.value)}
                  placeholder="Ex.: Pontos Salvador — Lote 02"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm outline-none focus:border-[#0088CC]"
                />
              </div>
              <div>
                <label className="block text-xs font-bold uppercase text-slate-600 mb-1">Bairro padrão (facultativo)</label>
                <input
                  value={impBairro}
                  onChange={(e) => setImpBairro(e.target.value)}
                  placeholder="Deixe vazio se o arquivo cobrir vários bairros"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm outline-none focus:border-[#0088CC]"
                />
              </div>
              <div>
                <label className="block text-xs font-bold uppercase text-slate-600 mb-1">Arquivo .KML ou .GeoJSON *</label>
                <label className="flex flex-col items-center justify-center border-2 border-dashed border-slate-300 rounded-xl p-6 cursor-pointer hover:border-[#0088CC] hover:bg-blue-50/30 transition">
                  <Upload className="w-7 h-7 text-[#0088CC] mb-2" />
                  <span className="text-sm font-medium text-slate-700">
                    {impFile ? impFile.name : 'Clique para selecionar arquivo (.kml ou .geojson)'}
                  </span>
                  <span className="text-xs text-slate-400 mt-1">Camadas do KML viram categorias automaticamente</span>
                  <input
                    type="file"
                    accept=".kml,.geojson,.json"
                    className="hidden"
                    onChange={(e) => setImpFile(e.target.files?.[0] || null)}
                  />
                </label>
              </div>
              {impMsg && <div className="text-xs text-[#E04428] bg-red-50 border border-red-200 rounded-xl p-3">{impMsg}</div>}
              <div className="flex justify-end gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => setModalImport(false)}
                  className="px-4 py-2 rounded-xl border border-slate-300 text-sm cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={impLoading}
                  className="px-5 py-2 rounded-xl bg-[#E04428] hover:bg-[#C8381E] text-white text-sm font-semibold cursor-pointer disabled:opacity-60"
                >
                  {impLoading ? 'Importando...' : 'SALVAR E IMPORTAR'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal Modificar Ponto */}
      {editando && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <div className="bg-white rounded-2xl shadow-xl max-w-lg w-full overflow-hidden">
            <div className="bg-[#1E2C3E] text-white px-5 py-4 flex items-center justify-between">
              <h3 className="font-bold">Modificar Ponto</h3>
              <button onClick={() => setEditando(null)} className="text-slate-300 hover:text-white cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={salvarEdicaoPonto} className="p-5 space-y-3.5">
              <div>
                <label className="block text-xs font-bold uppercase text-slate-600 mb-1">Descrição</label>
                <input
                  value={editando.descricao}
                  onChange={(e) => setEditando({ ...editando, descricao: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold uppercase text-slate-600 mb-1">Bairro (facultativo)</label>
                  <input
                    value={editando.bairro || ''}
                    onChange={(e) => setEditando({ ...editando, bairro: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold uppercase text-slate-600 mb-1">Grupo de Pontos</label>
                  <select
                    value={editando.grupo_id ?? ''}
                    onChange={(e) =>
                      setEditando({ ...editando, grupo_id: e.target.value ? Number(e.target.value) : null })
                    }
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
                  >
                    <option value="">Sem grupo</option>
                    {grupos.map((g) => (
                      <option key={g.id} value={g.id}>{g.nome}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-bold uppercase text-slate-600 mb-1">Raio (metros)</label>
                  <input
                    type="number"
                    step="0.5"
                    value={editando.raio_metros}
                    onChange={(e) => setEditando({ ...editando, raio_metros: Number(e.target.value) })}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm font-mono"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold uppercase text-slate-600 mb-1">Valor do Ponto (R$)</label>
                  <input
                    type="number"
                    step="0.01"
                    value={editando.valor_reais}
                    onChange={(e) => setEditando({ ...editando, valor_reais: Number(e.target.value) })}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm font-mono"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold uppercase text-slate-600 mb-1">Latitude</label>
                  <input
                    type="number"
                    step="0.0000001"
                    value={editando.latitude}
                    onChange={(e) => setEditando({ ...editando, latitude: Number(e.target.value) })}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm font-mono"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold uppercase text-slate-600 mb-1">Longitude</label>
                  <input
                    type="number"
                    step="0.0000001"
                    value={editando.longitude}
                    onChange={(e) => setEditando({ ...editando, longitude: Number(e.target.value) })}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm font-mono"
                  />
                </div>
              </div>
              <div className="flex justify-end gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => setEditando(null)}
                  className="px-4 py-2 rounded-xl border border-slate-300 text-sm cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 rounded-xl bg-[#E04428] hover:bg-[#C8381E] text-white text-sm font-semibold cursor-pointer"
                >
                  SALVAR
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <ConfirmModal
        open={Boolean(deleteTarget)}
        titulo="Excluir Ponto de Arte"
        mensagem={`Deseja realmente excluir o ponto "${deleteTarget?.descricao}"?`}
        onConfirm={excluirPonto}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
};
