import React, { useEffect, useState, useCallback } from 'react';
import { Layers, Wand2, Plus, Trash2, CheckCircle2, CalendarCheck2, Lock } from 'lucide-react';
import { api } from '../api';
import type { Cidade, GrupoPontos, Ponto } from '../types';
import { ConfirmModal } from '../components/ConfirmModal';

interface GroupsTabProps {
  cidade: Cidade;
  onChanged?: () => void;
}

export const GroupsTab: React.FC<GroupsTabProps> = ({ cidade, onChanged }) => {
  const [grupos, setGrupos] = useState<GrupoPontos[]>([]);
  const [pontosLivres, setPontosLivres] = useState<Ponto[]>([]);
  const [distribuicaoEm, setDistribuicaoEm] = useState<string>(cidade.distribuicao_grupos_em || '');
  const [nomeNovo, setNomeNovo] = useState('');
  const [selecionados, setSelecionados] = useState<number[]>([]);
  const [erro, setErro] = useState('');
  const [okMsg, setOkMsg] = useState('');

  const [qtdAuto, setQtdAuto] = useState('32');
  const [prefixoAuto, setPrefixoAuto] = useState('A');
  const [excluirTesteAlfa, setExcluirTesteAlfa] = useState(true);
  const [deleteTarget, setDeleteTarget] = useState<GrupoPontos | null>(null);

  const carregar = useCallback(async () => {
    const [g, p, resumo] = await Promise.all([
      api<GrupoPontos[]>(`/api/cidades/${cidade.id}/grupos`),
      api<{ itens: Ponto[] }>(`/api/cidades/${cidade.id}/pontos?grupo_id=SEM_GRUPO&limite=500`),
      api<{ cidade: Cidade }>(`/api/cidades/${cidade.id}/resumo`),
    ]);
    setGrupos(g);
    setPontosLivres(p.itens);
    setDistribuicaoEm(resumo.cidade.distribuicao_grupos_em || '');
  }, [cidade.id]);

  useEffect(() => {
    carregar();
  }, [carregar]);

  async function handleAutoDistribuir() {
    setErro('');
    setOkMsg('');
    try {
      const res = await api<{ total_grupos: number; total_pontos_distribuidos: number }>(
        `/api/cidades/${cidade.id}/grupos/auto-distribuir`,
        {
          method: 'POST',
          body: JSON.stringify({
            quantidade_grupos: Number(qtdAuto),
            prefixo: prefixoAuto,
            excluir_teste_alfa: excluirTesteAlfa,
          }),
        }
      );
      setOkMsg(
        `${res.total_grupos} grupos gerados equilibradamente com ${res.total_pontos_distribuidos} pontos (~${Math.floor(
          res.total_pontos_distribuidos / res.total_grupos
        )} pontos por grupo).`
      );
      await carregar();
      onChanged?.();
    } catch (err: any) {
      setErro(err.message);
    }
  }

  async function handleCriarManual(e: React.FormEvent) {
    e.preventDefault();
    setErro('');
    setOkMsg('');
    try {
      await api(`/api/cidades/${cidade.id}/grupos`, {
        method: 'POST',
        body: JSON.stringify({ nome: nomeNovo, pontos_ids: selecionados }),
      });
      setNomeNovo('');
      setSelecionados([]);
      setOkMsg('Grupo criado com sucesso.');
      await carregar();
      onChanged?.();
    } catch (err: any) {
      setErro(err.message);
    }
  }

  async function confirmarExclusao() {
    if (!deleteTarget) return;
    await api(`/api/grupos/${deleteTarget.id}`, { method: 'DELETE' });
    setDeleteTarget(null);
    await carregar();
    onChanged?.();
  }

  const totalDistribuido = grupos.reduce((acc, g) => acc + g.total_pontos, 0);

  return (
    <div className="space-y-5">
      <div>
        <h2 className="text-xl font-bold text-[#1E2C3E]">Grupos de Pontos</h2>
        <p className="text-xs text-slate-500 mt-0.5">
          Agrupamentos equilibrados (ex.: <span className="font-mono">A.001</span> a <span className="font-mono">A.032</span>)
          usados para associar 1 artista por grupo a cada rodada.
        </p>
      </div>

      {/* Gerador automático equilibrado */}
      <div className="bg-white rounded-2xl border border-slate-200 p-5">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
          <div className="flex items-center gap-2 text-[#1E2C3E] font-bold text-sm">
            <Wand2 className="w-4 h-4 text-[#0088CC]" />
            <span>Distribuição Automática Equilibrada por Camada KML</span>
          </div>
          {distribuicaoEm && (
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-semibold">
              <CalendarCheck2 className="w-3.5 h-3.5" />
              Distribuição realizada em {formatarDataHoraPt(distribuicaoEm)}
            </span>
          )}
        </div>
        <div className="flex flex-wrap items-end gap-4">
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">Qtd. de Grupos (= nº artistas)</label>
            <input
              type="number"
              min={1}
              max={128}
              disabled={Boolean(distribuicaoEm)}
              value={qtdAuto}
              onChange={(e) => setQtdAuto(e.target.value)}
              className="w-28 px-3 py-2 rounded-xl border border-slate-300 text-sm font-mono disabled:bg-slate-100 disabled:text-slate-400"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">Prefixo</label>
            <input
              maxLength={3}
              disabled={Boolean(distribuicaoEm)}
              value={prefixoAuto}
              onChange={(e) => setPrefixoAuto(e.target.value.toUpperCase())}
              className="w-20 px-3 py-2 rounded-xl border border-slate-300 text-sm font-mono uppercase disabled:bg-slate-100 disabled:text-slate-400"
            />
          </div>
          <label className="inline-flex items-center gap-2 text-xs text-slate-700 pb-2.5 cursor-pointer">
            <input
              type="checkbox"
              disabled={Boolean(distribuicaoEm)}
              checked={excluirTesteAlfa}
              onChange={(e) => setExcluirTesteAlfa(e.target.checked)}
              className="rounded"
            />
            Ignorar camada "Teste Alfa"
          </label>
          <button
            onClick={handleAutoDistribuir}
            disabled={Boolean(distribuicaoEm)}
            className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-sm font-semibold transition ${
              distribuicaoEm
                ? 'bg-slate-200 text-slate-500 cursor-not-allowed'
                : 'bg-[#0088CC] hover:bg-[#0074AD] text-white cursor-pointer'
            }`}
          >
            {distribuicaoEm && <Lock className="w-4 h-4" />}
            Distribuir Pontos Automaticamente
          </button>
        </div>
        <p className="text-xs text-slate-400 mt-2.5">
          {distribuicaoEm
            ? 'A distribuição automática já foi executada para esta cidade e permanece inativa para preservar os grupos configurados.'
            : 'Garante que cada grupo receba a mesma proporção de pontos de Orla/Centro, Subúrbio, Cultura, Praças e Centros Comerciais.'}
        </p>
      </div>

      {okMsg && (
        <div className="flex items-center gap-2 text-xs font-medium text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-xl px-4 py-3">
          <CheckCircle2 className="w-4 h-4" /> {okMsg}
        </div>
      )}
      {erro && (
        <div className="text-xs font-medium text-[#E04428] bg-red-50 border border-red-200 rounded-xl px-4 py-3">
          {erro}
        </div>
      )}

      <div className="grid lg:grid-cols-3 gap-5">
        {/* Lista de grupos existentes */}
        <div className="lg:col-span-2 bg-white rounded-2xl border border-slate-200 p-5">
          <div className="flex items-center justify-between mb-4">
            <h3 className="font-bold text-sm text-[#1E2C3E] flex items-center gap-2">
              <Layers className="w-4 h-4 text-[#E04428]" />
              Grupos Cadastrados ({grupos.length})
            </h3>
            <span className="text-xs text-slate-500">{totalDistribuido} pontos agrupados</span>
          </div>

          {grupos.length === 0 ? (
            <p className="text-sm text-slate-400 py-8 text-center">Nenhum grupo criado ainda.</p>
          ) : (
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
              {grupos.map((g) => (
                <div
                  key={g.id}
                  className="rounded-xl border border-slate-200 bg-slate-50/70 px-3 py-2.5 flex items-center justify-between"
                >
                  <div>
                    <div className="font-mono font-bold text-sm text-[#1E2C3E]">{g.nome}</div>
                    <div className="text-xs text-slate-500">{g.total_pontos} pontos</div>
                  </div>
                  <button
                    onClick={() => setDeleteTarget(g)}
                    className="p-1 text-slate-400 hover:text-[#E04428] cursor-pointer"
                    title="Excluir grupo"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Criação manual de grupo */}
        <div className="bg-white rounded-2xl border border-slate-200 p-5">
          <h3 className="font-bold text-sm text-[#1E2C3E] flex items-center gap-2 mb-3">
            <Plus className="w-4 h-4 text-[#0088CC]" />
            Novo Grupo Manual
          </h3>
          <form onSubmit={handleCriarManual} className="space-y-3">
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Nome do Grupo (padrão A.001)</label>
              <input
                required
                value={nomeNovo}
                onChange={(e) => setNomeNovo(e.target.value.toUpperCase())}
                placeholder="Ex.: B.001"
                className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm font-mono uppercase"
              />
            </div>
            <div>
              <div className="flex justify-between text-xs text-slate-600 mb-1">
                <span>Pontos livres ({pontosLivres.length})</span>
                <span className="font-semibold text-[#0088CC]">{selecionados.length} selecionados</span>
              </div>
              <div className="max-h-52 overflow-y-auto border border-slate-200 rounded-xl divide-y divide-slate-100">
                {pontosLivres.length === 0 ? (
                  <div className="p-3 text-xs text-slate-400 text-center">Todos os pontos já estão em grupos.</div>
                ) : (
                  pontosLivres.slice(0, 80).map((p) => (
                    <label key={p.id} className="flex items-center gap-2 px-3 py-2 text-xs hover:bg-slate-50 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={selecionados.includes(p.id)}
                        onChange={(e) =>
                          setSelecionados((prev) =>
                            e.target.checked ? [...prev, p.id] : prev.filter((id) => id !== p.id)
                          )
                        }
                      />
                      <span className="truncate">{p.descricao}</span>
                    </label>
                  ))
                )}
              </div>
            </div>
            <button
              type="submit"
              className="w-full py-2.5 rounded-xl bg-[#E04428] hover:bg-[#C8381E] text-white text-sm font-semibold cursor-pointer"
            >
              SALVAR GRUPO
            </button>
          </form>
        </div>
      </div>

      <ConfirmModal
        open={Boolean(deleteTarget)}
        titulo="Excluir Grupo de Pontos"
        mensagem={`Deseja excluir o grupo "${deleteTarget?.nome}"? Os pontos dele ficarão sem grupo, mas não serão apagados.`}
        onConfirm={confirmarExclusao}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
};

function formatarDataHoraPt(raw: string): string {
  if (!raw) return '—';
  const limpo = raw.replace('T', ' ').slice(0, 16);
  const [data, hora] = limpo.split(' ');
  const partes = (data || '').split('-');
  if (partes.length !== 3) return raw;
  return `${partes[2]}/${partes[1]}/${partes[0]}${hora ? ` às ${hora}` : ''}`;
}
