import React, { useEffect, useState, useCallback } from 'react';
import { Gift, Handshake, Megaphone, Plus, Trash2, CheckCircle2, ShieldAlert, Check, X, SlidersHorizontal, Save } from 'lucide-react';
import { api } from '../api';
import type { AnuncioReserva, Cidade, Mostra, Parceiro, Premio, Rodada } from '../types';
import { ConfirmModal } from '../components/ConfirmModal';

interface PartnersTabProps {
  cidade: Cidade;
}

export const PartnersTab: React.FC<PartnersTabProps> = ({ cidade }) => {
  const [parceiros, setParceiros] = useState<Parceiro[]>([]);
  const [tipos, setTipos] = useState<Array<{ id: number; nome: string }>>([]);
  const [mostra, setMostra] = useState<Mostra | null>(null);
  const [rodadas, setRodadas] = useState<Rodada[]>([]);
  const [premios, setPremios] = useState<Premio[]>([]);
  const [reservas, setReservas] = useState<AnuncioReserva[]>([]);
  const [criativos, setCriativos] = useState<any[]>([]);
  const [cfgPermuta, setCfgPermuta] = useState({
    cota_pontos_por_premio_parceiro: 10,
    percentual_max_parceiros_cidade: 10,
  });
  const [salvandoCfg, setSalvandoCfg] = useState(false);

  const [novoTipo, setNovoTipo] = useState('');
  const [formParc, setFormParc] = useState({
    nome: '',
    tipo_parceiro_id: '',
    email: '',
    data_assinatura: new Date().toISOString().slice(0, 10),
    data_renovacao: '',
  });
  const [formPremio, setFormPremio] = useState({
    rodada_id: '',
    parceiro_id: '',
    nome: '',
    descricao: '',
    percentual_troca: 70,
  });
  const [formReserva, setFormReserva] = useState({
    titulo: '',
    tipo: 'institucional_artdoor' as 'institucional_artdoor' | 'filantropico',
    cta_url: 'https://www.artdoor.com.br',
  });

  const [msg, setMsg] = useState('');
  const [deleteInfo, setDeleteInfo] = useState<{ url: string; nome: string } | null>(null);

  const carregar = useCallback(async () => {
    const [ps, tps, ms, resv, cr, cfgs] = await Promise.all([
      api<Parceiro[]>(`/api/cidades/${cidade.id}/parceiros`),
      api<Array<{ id: number; nome: string }>>('/api/tipos-parceiro'),
      api<Mostra[]>(`/api/cidades/${cidade.id}/mostras`),
      api<AnuncioReserva[]>('/api/anuncios-reserva'),
      api<any[]>('/api/moderacao/criativos'),
      api<Array<{ chave: string; valor: string }>>('/api/configuracoes'),
    ]);
    setParceiros(ps);
    setTipos(tps);
    setReservas(resv);
    setCriativos(cr);
    const mapCfg = Object.fromEntries((cfgs || []).map((c) => [c.chave, c.valor]));
    setCfgPermuta({
      cota_pontos_por_premio_parceiro: Number(mapCfg.cota_pontos_por_premio_parceiro ?? 10) || 10,
      percentual_max_parceiros_cidade: Number(mapCfg.percentual_max_parceiros_cidade ?? 10) || 10,
    });

    const ativa = ms.find((m) => m.status === 'ativa') || ms[0];
    if (ativa) {
      const [det, prs] = await Promise.all([
        api<Mostra>(`/api/mostras/${ativa.id}`),
        api<Premio[]>(`/api/mostras/${ativa.id}/premios`),
      ]);
      setMostra(det);
      setRodadas(det.rodadas || []);
      setPremios(prs);
    }
  }, [cidade.id]);

  useEffect(() => {
    carregar();
  }, [carregar]);

  async function addTipo() {
    if (!novoTipo.trim()) return;
    await api('/api/tipos-parceiro', { method: 'POST', body: JSON.stringify({ nome: novoTipo }) });
    setNovoTipo('');
    await carregar();
  }

  async function addParceiro(e: React.FormEvent) {
    e.preventDefault();
    await api(`/api/cidades/${cidade.id}/parceiros`, { method: 'POST', body: JSON.stringify(formParc) });
    setFormParc({ nome: '', tipo_parceiro_id: '', email: '', data_assinatura: new Date().toISOString().slice(0, 10), data_renovacao: '' });
    setMsg('Parceiro cultural cadastrado!');
    await carregar();
  }

  async function addPremio(e: React.FormEvent) {
    e.preventDefault();
    if (!mostra) return;
    await api(`/api/mostras/${mostra.id}/premios`, {
      method: 'POST',
      body: JSON.stringify({
        ...formPremio,
        rodada_id: formPremio.rodada_id ? Number(formPremio.rodada_id) : null,
        parceiro_id: formPremio.parceiro_id ? Number(formPremio.parceiro_id) : null,
      }),
    });
    setFormPremio({ rodada_id: '', parceiro_id: '', nome: '', descricao: '', percentual_troca: 70 });
    setMsg('Prêmio cadastrado!');
    await carregar();
  }

  async function addReserva(e: React.FormEvent) {
    e.preventDefault();
    await api('/api/anuncios-reserva', { method: 'POST', body: JSON.stringify(formReserva) });
    setFormReserva({ titulo: '', tipo: 'institucional_artdoor', cta_url: 'https://www.artdoor.com.br' });
    setMsg('Anúncio reserva adicionado ao pool!');
    await carregar();
  }

  async function confirmarDelete() {
    if (!deleteInfo) return;
    await api(deleteInfo.url, { method: 'DELETE' });
    setDeleteInfo(null);
    await carregar();
  }

  async function moderarCriativo(origem: string, id: number, acao: 'aprovar' | 'recusar') {
    await api(`/api/moderacao/criativos/${origem}/${id}`, {
      method: 'POST',
      body: JSON.stringify({ acao, motivo: acao === 'recusar' ? 'Ajustar arte às diretrizes do Artdoor' : '' }),
    });
    setMsg(`Criativo ${acao === 'aprovar' ? 'aprovado em 1 clique!' : 'recusado.'}`);
    await carregar();
  }

  async function salvarRegrasPermuta(e: React.FormEvent) {
    e.preventDefault();
    setSalvandoCfg(true);
    try {
      await api('/api/configuracoes', {
        method: 'PUT',
        body: JSON.stringify({
          cota_pontos_por_premio_parceiro: cfgPermuta.cota_pontos_por_premio_parceiro,
          percentual_max_parceiros_cidade: cfgPermuta.percentual_max_parceiros_cidade,
        }),
      });
      setMsg(
        `Regras de permuta atualizadas! Agora cada prêmio cultural sorteia ${cfgPermuta.cota_pontos_por_premio_parceiro} pontos (teto de ${cfgPermuta.percentual_max_parceiros_cidade}% da cidade).`
      );
      await carregar();
    } finally {
      setSalvandoCfg(false);
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-xl font-bold text-[#1E2C3E]">Parceiros Culturais, Prêmios & Anúncios Reserva</h2>
        <p className="text-xs text-slate-500 mt-0.5">
          Prêmios semanais (troca voluntária padrão 70%) + Prêmios da Mostra + Pool reserva para pontos sem anunciante.
        </p>
      </div>

      {msg && (
        <div className="flex items-center gap-2 text-xs font-medium text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-xl px-4 py-3">
          <CheckCircle2 className="w-4 h-4" /> {msg}
        </div>
      )}

      {/* Regras de Permuta Cultural (configuráveis pela KEN para o Admin Parceiros) */}
      <form
        onSubmit={salvarRegrasPermuta}
        className="bg-white rounded-2xl border border-slate-200 p-5 flex flex-wrap items-end justify-between gap-4"
      >
        <div className="space-y-1 max-w-md">
          <h3 className="font-bold text-sm text-[#1E2C3E] flex items-center gap-2">
            <SlidersHorizontal className="w-4 h-4 text-[#0088CC]" />
            Regras de Permuta Cultural (Admin Parceiros)
          </h3>
          <p className="text-xs text-slate-500">
            Define quantos pontos aleatórios cada prêmio cultural libera e o teto percentual máximo da cidade destinado a
            parceiros por rodada.
          </p>
        </div>

        <div className="flex flex-wrap items-end gap-3">
          <div>
            <label className="block text-[11px] font-bold text-slate-600 mb-1">Pontos por Prêmio</label>
            <input
              type="number"
              min={1}
              max={200}
              value={cfgPermuta.cota_pontos_por_premio_parceiro}
              onChange={(e) =>
                setCfgPermuta({ ...cfgPermuta, cota_pontos_por_premio_parceiro: Math.max(1, Number(e.target.value)) })
              }
              className="w-28 px-3 py-2 rounded-xl border border-slate-300 text-sm font-bold text-[#1E2C3E]"
            />
          </div>
          <div>
            <label className="block text-[11px] font-bold text-slate-600 mb-1">Teto da Cidade (%)</label>
            <input
              type="number"
              min={1}
              max={50}
              value={cfgPermuta.percentual_max_parceiros_cidade}
              onChange={(e) =>
                setCfgPermuta({ ...cfgPermuta, percentual_max_parceiros_cidade: Math.max(1, Number(e.target.value)) })
              }
              className="w-28 px-3 py-2 rounded-xl border border-slate-300 text-sm font-bold text-[#1E2C3E]"
            />
          </div>
          <div className="text-xs text-slate-500 pb-2">
            Em <strong>{cidade.nome}</strong> ({cidade.total_pontos || 2240} pts): até{' '}
            <strong className="text-[#0088CC]">
              {Math.floor(((cidade.total_pontos || 2240) * cfgPermuta.percentual_max_parceiros_cidade) / 100)} pts/rodada
            </strong>
          </div>
          <button
            type="submit"
            disabled={salvandoCfg}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#0088CC] hover:bg-[#0074AD] text-white text-xs font-bold cursor-pointer disabled:opacity-50"
          >
            <Save className="w-3.5 h-3.5" /> {salvandoCfg ? 'Salvando...' : 'Salvar Regras'}
          </button>
        </div>
      </form>

      {/* Moderação de Criativos em 1 clique (Anunciantes + Parceiros) */}
      <div className="bg-white rounded-2xl border border-slate-200 p-5">
        <h3 className="font-bold text-sm text-[#1E2C3E] flex items-center gap-2 mb-3">
          <ShieldAlert className="w-4 h-4 text-[#E04428]" />
          Moderação de Anúncios em 1 Clique ({criativos.length})
        </h3>
        {criativos.length === 0 ? (
          <p className="text-xs text-slate-400">
            Nenhum criativo enviado ainda pelos Portais do Anunciante ou do Parceiro.
          </p>
        ) : (
          <div className="divide-y divide-slate-100">
            {criativos.map((c) => (
              <div key={`${c.origem}-${c.id}`} className="py-3 flex flex-wrap items-center justify-between gap-3 text-xs">
                <div>
                  <div className="font-bold text-[#1E2C3E] flex items-center gap-2">
                    <span>{c.anuncio_titulo || c.campanha}</span>
                    <span className="px-2 py-0.5 rounded bg-slate-100 uppercase font-mono text-[10px]">
                      {c.origem}
                    </span>
                    <span
                      className={`px-2 py-0.5 rounded-full font-bold ${
                        c.status_criativo === 'aprovado'
                          ? 'bg-emerald-100 text-emerald-800'
                          : c.status_criativo === 'recusado'
                          ? 'bg-red-100 text-red-700'
                          : 'bg-amber-100 text-amber-800'
                      }`}
                    >
                      {c.status_criativo}
                    </span>
                  </div>
                  <div className="text-slate-500 mt-0.5">
                    {c.entidade_nome} {c.cliente_nome ? `(${c.cliente_nome})` : ''} • {c.qtd_pontos} pontos • Pagamento: {c.status_pagamento}
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    onClick={() => moderarCriativo(c.origem, c.id, 'aprovar')}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-bold cursor-pointer"
                  >
                    <Check className="w-3.5 h-3.5" /> Aprovar
                  </button>
                  <button
                    onClick={() => moderarCriativo(c.origem, c.id, 'recusar')}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-red-200 text-[#E04428] hover:bg-red-50 font-bold cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" /> Recusar
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Parceiros + Prêmios */}
      <div className="grid lg:grid-cols-2 gap-5">
        {/* Parceiros */}
        <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-4">
          <h3 className="font-bold text-sm text-[#1E2C3E] flex items-center gap-2">
            <Handshake className="w-4 h-4 text-[#0088CC]" /> Parceiros Culturais ({parceiros.length})
          </h3>

          <div className="divide-y divide-slate-100">
            {parceiros.map((p) => (
              <div key={p.id} className="py-2.5 flex justify-between gap-2 text-sm">
                <div>
                  <div className="font-semibold text-[#1E2C3E]">{p.nome}</div>
                  <div className="text-xs text-slate-500">
                    {p.tipo_nome || 'Cultural'} • Contrato: {p.data_assinatura || '—'} até {p.data_renovacao || '—'}
                  </div>
                </div>
                <button
                  onClick={() => setDeleteInfo({ url: `/api/parceiros/${p.id}`, nome: p.nome })}
                  className="p-1 text-slate-400 hover:text-[#E04428] cursor-pointer"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            ))}
          </div>

          <form onSubmit={addParceiro} className="pt-3 border-t border-slate-100 space-y-2.5">
            <div className="text-xs font-bold uppercase text-slate-500">Novo Parceiro</div>
            <input
              required
              placeholder="Nome do parceiro (ex.: Cinema Glauber Rocha)"
              value={formParc.nome}
              onChange={(e) => setFormParc({ ...formParc, nome: e.target.value })}
              className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
            />
            <div className="grid grid-cols-2 gap-2">
              <select
                value={formParc.tipo_parceiro_id}
                onChange={(e) => setFormParc({ ...formParc, tipo_parceiro_id: e.target.value })}
                className="px-3 py-2 rounded-xl border border-slate-300 text-sm"
              >
                <option value="">Tipo de parceiro...</option>
                {tipos.map((t) => (
                  <option key={t.id} value={t.id}>{t.nome}</option>
                ))}
              </select>
              <div className="flex gap-1">
                <input
                  placeholder="Novo tipo (+)"
                  value={novoTipo}
                  onChange={(e) => setNovoTipo(e.target.value)}
                  className="w-full px-2.5 py-2 rounded-xl border border-slate-300 text-xs"
                />
                <button
                  type="button"
                  onClick={addTipo}
                  className="px-2.5 rounded-xl bg-slate-200 hover:bg-slate-300 text-xs font-bold cursor-pointer"
                >
                  +
                </button>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="block text-[11px] text-slate-500 mb-0.5">Assinatura</label>
                <input
                  type="date"
                  value={formParc.data_assinatura}
                  onChange={(e) => setFormParc({ ...formParc, data_assinatura: e.target.value })}
                  className="w-full px-3 py-1.5 rounded-xl border border-slate-300 text-xs"
                />
              </div>
              <div>
                <label className="block text-[11px] text-slate-500 mb-0.5">Fim / Renovação</label>
                <input
                  type="date"
                  value={formParc.data_renovacao}
                  onChange={(e) => setFormParc({ ...formParc, data_renovacao: e.target.value })}
                  className="w-full px-3 py-1.5 rounded-xl border border-slate-300 text-xs"
                />
              </div>
            </div>
            <button
              type="submit"
              className="w-full py-2 rounded-xl bg-[#0088CC] hover:bg-[#0074AD] text-white text-sm font-semibold cursor-pointer"
            >
              Cadastrar Parceiro
            </button>
          </form>
        </div>

        {/* Prêmios */}
        <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-4">
          <h3 className="font-bold text-sm text-[#1E2C3E] flex items-center gap-2">
            <Gift className="w-4 h-4 text-[#E04428]" /> Prêmios da Mostra Ativa ({premios.length})
          </h3>

          <div className="divide-y divide-slate-100">
            {premios.map((pr) => (
              <div key={pr.id} className="py-2.5 flex justify-between gap-2 text-sm">
                <div>
                  <div className="font-semibold text-[#1E2C3E]">{pr.nome}</div>
                  <div className="text-xs text-slate-500">
                    {pr.rodada_codigo ? `Rodada ${pr.rodada_codigo} • Troca: ${pr.percentual_troca}% pts` : 'Prêmio Final da Mostra'}
                    {pr.parceiro_nome ? ` • ${pr.parceiro_nome}` : ''}
                  </div>
                </div>
                <button
                  onClick={() => setDeleteInfo({ url: `/api/premios/${pr.id}`, nome: pr.nome })}
                  className="p-1 text-slate-400 hover:text-[#E04428] cursor-pointer"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            ))}
          </div>

          <form onSubmit={addPremio} className="pt-3 border-t border-slate-100 space-y-2.5">
            <div className="text-xs font-bold uppercase text-slate-500">Novo Prêmio</div>
            <input
              required
              placeholder="Nome do Prêmio (ex.: 2 Ingressos Teatro)"
              value={formPremio.nome}
              onChange={(e) => setFormPremio({ ...formPremio, nome: e.target.value })}
              className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
            />
            <div className="grid grid-cols-2 gap-2">
              <select
                value={formPremio.rodada_id}
                onChange={(e) => setFormPremio({ ...formPremio, rodada_id: e.target.value })}
                className="px-3 py-2 rounded-xl border border-slate-300 text-xs"
              >
                <option value="">Prêmio Final da Mostra</option>
                {rodadas.map((r) => (
                  <option key={r.id} value={r.id}>Rodada {r.codigo}</option>
                ))}
              </select>
              <select
                value={formPremio.parceiro_id}
                onChange={(e) => setFormPremio({ ...formPremio, parceiro_id: e.target.value })}
                className="px-3 py-2 rounded-xl border border-slate-300 text-xs"
              >
                <option value="">Parceiro (opcional)</option>
                {parceiros.map((p) => (
                  <option key={p.id} value={p.id}>{p.nome}</option>
                ))}
              </select>
            </div>
            <div className="flex items-center gap-3">
              <label className="text-xs text-slate-600">Troca semanal (% pontos):</label>
              <input
                type="number"
                min={0}
                max={100}
                value={formPremio.percentual_troca}
                onChange={(e) => setFormPremio({ ...formPremio, percentual_troca: Number(e.target.value) })}
                className="w-20 px-2.5 py-1.5 rounded-lg border border-slate-300 text-xs font-mono"
              />
            </div>
            <button
              type="submit"
              className="w-full py-2 rounded-xl bg-[#E04428] hover:bg-[#C8381E] text-white text-sm font-semibold cursor-pointer"
            >
              Cadastrar Prêmio
            </button>
          </form>
        </div>
      </div>

      {/* Pool de Anúncios Reserva (Fallback) */}
      <div className="bg-white rounded-2xl border border-slate-200 p-5">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
          <div>
            <h3 className="font-bold text-sm text-[#1E2C3E] flex items-center gap-2">
              <Megaphone className="w-4 h-4 text-[#F59E0B]" />
              Pool de Anúncios Reserva (Fallback para pontos sem anunciante)
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Exibidos automaticamente em pontos vagos sem bloquear sua disponibilidade no Admin Anunciantes.
            </p>
          </div>
        </div>

        <div className="grid md:grid-cols-2 gap-4">
          <div className="space-y-2">
            {reservas.map((r) => (
              <div key={r.id} className="rounded-xl border border-slate-200 px-3.5 py-2.5 flex items-center justify-between gap-2">
                <div>
                  <div className="text-sm font-semibold text-[#1E2C3E]">{r.titulo}</div>
                  <div className="text-xs text-slate-500">
                    {r.tipo === 'institucional_artdoor' ? 'Institucional ArtDoor' : 'Campanha Filantrópica / Cultural'} • {r.cta_url}
                  </div>
                </div>
                <button
                  onClick={() => setDeleteInfo({ url: `/api/anuncios-reserva/${r.id}`, nome: r.titulo })}
                  className="p-1 text-slate-400 hover:text-[#E04428] cursor-pointer"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            ))}
          </div>

          <form onSubmit={addReserva} className="space-y-2.5 bg-slate-50 rounded-xl p-4 border border-slate-200">
            <div className="text-xs font-bold uppercase text-slate-600 flex items-center gap-1">
              <Plus className="w-3.5 h-3.5" /> Adicionar Anúncio Reserva
            </div>
            <input
              required
              placeholder="Título da campanha reserva"
              value={formReserva.titulo}
              onChange={(e) => setFormReserva({ ...formReserva, titulo: e.target.value })}
              className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm bg-white"
            />
            <select
              value={formReserva.tipo}
              onChange={(e) => setFormReserva({ ...formReserva, tipo: e.target.value as any })}
              className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm bg-white"
            >
              <option value="institucional_artdoor">Institucional ArtDoor (Divulgação / "Anuncie aqui")</option>
              <option value="filantropico">Filantrópico / Cultural (ONG, Museu, Causa Social)</option>
            </select>
            <input
              placeholder="Link de destino (CTA)"
              value={formReserva.cta_url}
              onChange={(e) => setFormReserva({ ...formReserva, cta_url: e.target.value })}
              className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm bg-white"
            />
            <button
              type="submit"
              className="w-full py-2 rounded-xl bg-[#1E2C3E] hover:bg-[#0088CC] text-white text-sm font-semibold cursor-pointer"
            >
              Salvar no Pool Reserva
            </button>
          </form>
        </div>
      </div>

      <ConfirmModal
        open={Boolean(deleteInfo)}
        titulo="Confirmar Exclusão"
        mensagem={`Deseja excluir "${deleteInfo?.nome}"?`}
        onConfirm={confirmarDelete}
        onCancel={() => setDeleteInfo(null)}
      />
    </div>
  );
};
