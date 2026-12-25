import React, { useEffect, useState, useCallback } from 'react';
import { CalendarRange, Wand2, CheckCircle2, AlertCircle, Lock } from 'lucide-react';
import { api } from '../api';
import type { Artista, Cidade, GrupoPontos, Mostra, ProgramacaoItem, Rodada } from '../types';

interface ScheduleTabProps {
  cidade: Cidade;
}

export const ScheduleTab: React.FC<ScheduleTabProps> = ({ cidade }) => {
  const [mostra, setMostra] = useState<Mostra | null>(null);
  const [rodadas, setRodadas] = useState<Rodada[]>([]);
  const [rodadaSel, setRodadaSel] = useState<string>('');
  const [grupos, setGrupos] = useState<GrupoPontos[]>([]);
  const [artistas, setArtistas] = useState<Artista[]>([]);
  const [programacao, setProgramacao] = useState<ProgramacaoItem[]>([]);

  const [grupoManual, setGrupoManual] = useState('');
  const [artistaManual, setArtistaManual] = useState('');
  const [msg, setMsg] = useState('');
  const [erro, setErro] = useState('');

  const carregar = useCallback(async () => {
    const [ms, gs, arts] = await Promise.all([
      api<Mostra[]>(`/api/cidades/${cidade.id}/mostras`),
      api<GrupoPontos[]>(`/api/cidades/${cidade.id}/grupos`),
      api<Artista[]>('/api/artistas'),
    ]);
    setGrupos(gs);
    setArtistas(arts);

    const ativa = ms.find((m) => m.status === 'ativa') || ms[0];
    if (!ativa) return;

    const det = await api<Mostra>(`/api/mostras/${ativa.id}`);
    setMostra(det);
    const rds = det.rodadas || [];
    setRodadas(rds);

    const rid = rodadaSel || (rds[0] ? String(rds[0].id) : '');
    if (!rodadaSel && rid) setRodadaSel(rid);

    if (rid) {
      const prog = await api<ProgramacaoItem[]>(
        `/api/mostras/${ativa.id}/programacao?rodada_id=${rid}`
      );
      setProgramacao(prog);
    }
  }, [cidade.id, rodadaSel]);

  useEffect(() => {
    carregar();
  }, [carregar]);

  async function handleAutoGerar() {
    if (!mostra) return;
    setErro('');
    setMsg('');
    try {
      const res = await api<{ rodadas: number; alocacoes_por_rodada: number; total_alocacoes: number }>(
        `/api/mostras/${mostra.id}/programacao/auto-gerar`,
        { method: 'POST' }
      );
      setMsg(
        `Rodízio gerado com sucesso! ${res.total_alocacoes} alocações criadas ao longo de ${res.rodadas} rodadas (${res.alocacoes_por_rodada} por rodada), sem repetir grupo de pontos.`
      );
      await carregar();
    } catch (err: any) {
      setErro(err.message);
    }
  }

  async function handleVincularManual(e: React.FormEvent) {
    e.preventDefault();
    if (!mostra || !rodadaSel || !grupoManual || !artistaManual) return;
    setErro('');
    setMsg('');
    try {
      await api(`/api/mostras/${mostra.id}/programacao`, {
        method: 'POST',
        body: JSON.stringify({
          rodada_id: Number(rodadaSel),
          grupo_id: Number(grupoManual),
          artista_id: Number(artistaManual),
        }),
      });
      setMsg('Vínculo atualizado na rodada selecionada.');
      await carregar();
    } catch (err: any) {
      setErro(err.message);
    }
  }

  const rodadaAtualObj = rodadas.find((r) => String(r.id) === rodadaSel);
  const rodizioTravado = Boolean(mostra && mostra.status === 'ativa' && (mostra.total_programacao || 0) > 0);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-[#1E2C3E]">Programação Semanal (Rodízio das Obras)</h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Virada automática toda segunda-feira • Cada Grupo de Pontos recebe 1 único artista por rodada.
          </p>
        </div>
        {mostra && (
          <div className="flex flex-col items-end gap-1">
            <button
              onClick={handleAutoGerar}
              disabled={rodizioTravado}
              className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-sm font-semibold shadow-xs transition ${
                rodizioTravado
                  ? 'bg-slate-200 text-slate-500 cursor-not-allowed'
                  : 'bg-[#0088CC] hover:bg-[#0074AD] text-white cursor-pointer'
              }`}
            >
              {rodizioTravado ? <Lock className="w-4 h-4" /> : <Wand2 className="w-4 h-4" />}
              Gerar Rodízio Automático (13 Rodadas)
            </button>
            {rodizioTravado && (
              <span className="text-[11px] font-medium text-amber-700">
                Travado enquanto esta Mostra ativa tiver programação em andamento ({mostra.total_programacao} alocações)
              </span>
            )}
          </div>
        )}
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

      {!mostra ? (
        <div className="bg-white rounded-2xl border border-slate-200 p-10 text-center text-sm text-slate-500">
          Crie uma Mostra na aba <strong>Mostras & Curadores</strong> para gerenciar a programação.
        </div>
      ) : (
        <div className="grid lg:grid-cols-3 gap-5">
          {/* Grade da rodada */}
          <div className="lg:col-span-2 bg-white rounded-2xl border border-slate-200 overflow-hidden">
            <div className="bg-[#E04428] text-white px-5 py-3.5 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2 font-bold text-sm">
                <CalendarRange className="w-4 h-4" />
                <span>Mostra: {mostra.codigo}</span>
              </div>
              <select
                value={rodadaSel}
                onChange={(e) => setRodadaSel(e.target.value)}
                className="bg-white text-[#1E2C3E] text-xs font-mono font-bold px-3 py-1.5 rounded-lg"
              >
                {rodadas.map((r) => (
                  <option key={r.id} value={r.id}>
                    Rodada {r.codigo} ({r.data_inicio} → {r.data_fim})
                  </option>
                ))}
              </select>
            </div>

            {rodadaAtualObj && (
              <div className="px-5 py-2.5 bg-slate-50 border-b border-slate-200 text-xs text-slate-600 flex justify-between">
                <span>
                  Período: <strong>{rodadaAtualObj.data_inicio}</strong> até <strong>{rodadaAtualObj.data_fim}</strong>
                </span>
                <span>
                  Alocações nesta rodada: <strong>{programacao.length}</strong>
                </span>
              </div>
            )}

            {programacao.length === 0 ? (
              <div className="p-10 text-center text-sm text-slate-500">
                Nenhuma alocação nesta rodada ainda. Clique em <strong>Gerar Rodízio Automático</strong> acima!
              </div>
            ) : (
              <div className="divide-y divide-slate-100">
                {programacao.map((item) => (
                  <div key={item.id} className="px-5 py-3 flex items-center justify-between gap-3 text-sm">
                    <div className="flex items-center gap-3">
                      <span className="px-2.5 py-1 rounded-lg bg-[#1E2C3E] text-white font-mono text-xs font-bold">
                        {item.grupo_nome}
                      </span>
                      <div>
                        <div className="font-semibold text-[#1E2C3E]">{item.nome_artistico}</div>
                        <div className="text-xs text-slate-500">
                          {item.linguagem_nome} ({item.linguagem_sigla})
                        </div>
                      </div>
                    </div>
                    <span className="text-xs text-slate-500 font-mono">{item.total_pontos_grupo} pontos cobertos</span>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Ajuste manual */}
          <div className="bg-white rounded-2xl border border-slate-200 p-5 h-fit">
            <h3 className="font-bold text-sm text-[#1E2C3E] mb-1">Ajuste Manual na Rodada</h3>
            <p className="text-xs text-slate-500 mb-4">
              Associe ou substitua um artista em um grupo específico na rodada selecionada.
            </p>
            <form onSubmit={handleVincularManual} className="space-y-3">
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">Grupo de Pontos</label>
                <select
                  required
                  value={grupoManual}
                  onChange={(e) => setGrupoManual(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
                >
                  <option value="">Selecione o grupo...</option>
                  {grupos.map((g) => (
                    <option key={g.id} value={g.id}>
                      {g.nome} ({g.total_pontos} pontos)
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">Artista</label>
                <select
                  required
                  value={artistaManual}
                  onChange={(e) => setArtistaManual(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
                >
                  <option value="">Selecione o artista...</option>
                  {artistas.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.nome_artistico} [{a.linguagem_sigla}]
                    </option>
                  ))}
                </select>
              </div>
              <button
                type="submit"
                className="w-full py-2.5 rounded-xl bg-[#E04428] hover:bg-[#C8381E] text-white text-sm font-semibold cursor-pointer"
              >
                VINCULAR NA RODADA
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
