import React, { useEffect, useState, useCallback } from 'react';
import {
  Calendar,
  MapPin,
  Map as MapIcon,
  LayoutDashboard,
  Layers,
  Palette,
  CalendarRange,
  Gift,
  Trophy,
  ClipboardList,
  ArrowLeft,
  LogOut,
  Plus,
  Upload,
} from 'lucide-react';
import { api } from '../api';
import type { Cidade, Mostra, Rodada, UsuarioAdmin } from '../types';
import { PointsTab } from '../tabs/PointsTab';
import { GroupsTab } from '../tabs/GroupsTab';
import { CuratorshipTab } from '../tabs/CuratorshipTab';
import { ScheduleTab } from '../tabs/ScheduleTab';
import { PartnersTab } from '../tabs/PartnersTab';
import { ScoringSystemTab } from '../tabs/ScoringSystemTab';
import { SurveysQuizTab } from '../tabs/SurveysQuizTab';
import { corCategoria } from '../components/PointsMap';

type Aba = 'visao' | 'pontos' | 'grupos' | 'curadoria' | 'programacao' | 'parceiros' | 'pesquisas' | 'pontuacao';

interface ResumoCidade {
  cidade: Cidade;
  categorias: Array<{ categoria: string; total: number }>;
  mostras: Mostra[];
  mostra_ativa: Mostra | null;
  rodada_ativa: Rodada | null;
}

interface CityWorkspaceProps {
  cidade: Cidade;
  usuario: UsuarioAdmin;
  onTrocarCidade: () => void;
  onLogout: () => void;
}

export const CityWorkspace: React.FC<CityWorkspaceProps> = ({
  cidade,
  usuario,
  onTrocarCidade,
  onLogout,
}) => {
  const [aba, setAba] = useState<Aba>('visao');
  const [abrirImportacao, setAbrirImportacao] = useState(false);
  const [resumo, setResumo] = useState<ResumoCidade | null>(null);

  const carregarResumo = useCallback(async () => {
    const data = await api<ResumoCidade>(`/api/cidades/${cidade.id}/resumo`);
    setResumo(data);
  }, [cidade.id]);

  useEffect(() => {
    carregarResumo();
  }, [carregarResumo]);

  const menu: Array<{ id: Aba; label: string; icon: React.ReactNode }> = [
    { id: 'visao', label: 'Visão Geral', icon: <LayoutDashboard className="w-4 h-4" /> },
    { id: 'pontos', label: 'Pontos & Mapa', icon: <MapPin className="w-4 h-4" /> },
    { id: 'grupos', label: 'Grupos de Pontos', icon: <Layers className="w-4 h-4" /> },
    { id: 'curadoria', label: 'Mostras & B.O.A.', icon: <Palette className="w-4 h-4" /> },
    { id: 'programacao', label: 'Programação', icon: <CalendarRange className="w-4 h-4" /> },
    { id: 'parceiros', label: 'Parceiros & Prêmios', icon: <Gift className="w-4 h-4" /> },
    { id: 'pesquisas', label: 'Pesquisas & Quiz', icon: <ClipboardList className="w-4 h-4" /> },
    { id: 'pontuacao', label: 'Pontuação & Sistema', icon: <Trophy className="w-4 h-4" /> },
  ];

  const cidadeAtual = resumo?.cidade || cidade;

  return (
    <div className="min-h-screen bg-[#F4F6F9] flex flex-col">
      {/* Header escuro fiel ao Slide 3 */}
      <header className="bg-[#1E2C3E] text-white shadow-sm sticky top-0 z-30">
        <div className="max-w-7xl mx-auto px-5 py-3.5 flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3.5">
            <img src="/logo-color.png" alt="Artdoor" className="h-9 w-auto bg-white rounded-lg p-1" />
            <div className="flex items-center gap-2">
              <MapPin className="w-5 h-5 text-[#E04428]" />
              <span className="text-xl font-extrabold tracking-wide uppercase">{cidadeAtual.nome}</span>
              <span className="px-2 py-0.5 rounded bg-white/15 text-xs font-mono">{cidadeAtual.codigo}</span>
            </div>
          </div>

          <div className="flex items-center gap-3 text-xs">
            <button
              onClick={onTrocarCidade}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 transition cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              Trocar Cidade
            </button>
            <span className="text-slate-300 hidden md:inline">{usuario.nome}</span>
            <button
              onClick={onLogout}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white/10 hover:bg-[#E04428] transition cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5" />
              Sair
            </button>
          </div>
        </div>

        {/* Barra de navegação das abas */}
        <div className="bg-[#162231] border-t border-white/10">
          <div className="max-w-7xl mx-auto px-5 flex items-center gap-1 overflow-x-auto py-1.5">
            {menu.map((item) => (
              <button
                key={item.id}
                onClick={() => {
                  setAbrirImportacao(false);
                  setAba(item.id);
                }}
                className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-lg text-xs font-semibold whitespace-nowrap transition cursor-pointer ${
                  aba === item.id
                    ? 'bg-[#E04428] text-white shadow-xs'
                    : 'text-slate-300 hover:text-white hover:bg-white/10'
                }`}
              >
                {item.icon}
                <span>{item.label}</span>
              </button>
            ))}
          </div>
        </div>
      </header>

      {/* Conteúdo principal */}
      <main className="max-w-7xl w-full mx-auto px-5 py-7 flex-1">
        {aba === 'visao' && resumo && (
          <div className="space-y-6">
            {/* 3 cards KPI no topo (Slide 3) */}
            <div className="grid md:grid-cols-3 gap-4">
              <div className="bg-white rounded-2xl border border-slate-200/90 p-5 shadow-xs flex items-start gap-3.5">
                <div className="w-10 h-10 rounded-xl bg-blue-50 text-[#0088CC] flex items-center justify-center shrink-0">
                  <Calendar className="w-5 h-5" />
                </div>
                <div>
                  <div className="text-xs font-medium text-slate-500">Início da Operação</div>
                  <div className="text-lg font-bold text-[#1E2C3E] mt-0.5">
                    {formatarDataPt(cidadeAtual.inicio_operacao)}
                  </div>
                </div>
              </div>

              <div className="bg-white rounded-2xl border border-slate-200/90 p-5 shadow-xs flex items-start gap-3.5">
                <div className="w-10 h-10 rounded-xl bg-red-50 text-[#E04428] flex items-center justify-center shrink-0">
                  <MapPin className="w-5 h-5" />
                </div>
                <div>
                  <div className="text-xs font-medium text-slate-500">Número de Pontos</div>
                  <div className="text-2xl font-extrabold text-[#1E2C3E] leading-tight mt-0.5">
                    {(cidadeAtual.total_pontos ?? 0).toLocaleString('pt-BR')}
                  </div>
                  <div className="text-xs text-slate-400 mt-0.5">
                    {cidadeAtual.total_grupos ?? 0} grupos distribuídos
                  </div>
                </div>
              </div>

              <div className="bg-white rounded-2xl border border-slate-200/90 p-5 shadow-xs flex items-start gap-3.5">
                <div className="w-10 h-10 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center shrink-0">
                  <MapIcon className="w-5 h-5" />
                </div>
                <div>
                  <div className="text-xs font-medium text-slate-500">Municípios (Conurbação)</div>
                  <div className="text-xs font-semibold text-[#1E2C3E] mt-1 leading-relaxed">
                    {cidadeAtual.municipios_contiguos || cidadeAtual.nome}
                  </div>
                </div>
              </div>
            </div>

            {/* 2 cards centrais (Slide 3): Histórico de Mostras + Mostra Atual com faixa coral */}
            <div className="grid md:grid-cols-2 gap-5">
              <div className="bg-white rounded-2xl border border-slate-200/90 p-6 shadow-xs">
                <h2 className="text-base font-bold text-[#1E2C3E] mb-4">Mostras / Curadorias</h2>
                {resumo.mostras.length === 0 ? (
                  <p className="text-sm text-slate-400">Nenhuma Mostra cadastrada ainda.</p>
                ) : (
                  <ul className="space-y-2.5 text-sm">
                    {resumo.mostras.map((m) => (
                      <li
                        key={m.id}
                        className="flex items-center justify-between gap-2 pb-2 border-b border-slate-100 last:border-0"
                      >
                        <span className="font-mono text-xs sm:text-sm font-medium text-slate-700">{m.codigo}</span>
                        <span
                          className={`px-2 py-0.5 rounded-full text-[11px] font-semibold ${
                            m.status === 'ativa' ? 'bg-emerald-100 text-emerald-800' : 'bg-slate-100 text-slate-500'
                          }`}
                        >
                          {m.status}
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>

              <div className="bg-white rounded-2xl border border-slate-200/90 border-l-4 border-l-[#E04428] p-6 shadow-xs">
                <div className="text-xs font-extrabold uppercase tracking-wider text-[#E04428]">MOSTRA ATUAL</div>
                {resumo.mostra_ativa ? (
                  <div className="mt-3 space-y-3">
                    <div className="text-lg font-extrabold text-[#1E2C3E]">{resumo.mostra_ativa.codigo}</div>
                    <div>
                      <div className="text-xs font-bold text-slate-500">Curadores:</div>
                      <div className="text-sm text-slate-800 mt-0.5">
                        {(resumo.mostra_ativa.curadores_nomes || []).join(' / ') || 'Não vinculados'}
                      </div>
                    </div>
                    <div>
                      <div className="text-xs font-bold text-slate-500">Rodada ativa:</div>
                      <div className="text-sm text-slate-800 mt-0.5">
                        {resumo.rodada_ativa ? (
                          <>
                            <span className="font-mono font-semibold text-[#0088CC]">{resumo.rodada_ativa.codigo}</span>
                            {' • '}
                            {formatarDataPt(resumo.rodada_ativa.data_inicio)} a{' '}
                            {formatarDataPt(resumo.rodada_ativa.data_fim)}
                          </>
                        ) : (
                          'Sem rodada ativa'
                        )}
                      </div>
                    </div>
                  </div>
                ) : (
                  <p className="text-sm text-slate-500 mt-3">Nenhuma Mostra ativa no momento.</p>
                )}
              </div>
            </div>

            {/* Distribuição real por camada do KML */}
            {resumo.categorias.length > 0 && (
              <div className="bg-white rounded-2xl border border-slate-200/90 p-6 shadow-xs">
                <h3 className="text-sm font-bold text-[#1E2C3E] mb-4">
                  Camadas de Pontos Importadas ({resumo.categorias.length} categorias)
                </h3>
                <div className="grid sm:grid-cols-2 lg:grid-cols-5 gap-3">
                  {resumo.categorias.map((cat) => (
                    <div
                      key={cat.categoria}
                      className="rounded-xl border border-slate-200/80 bg-slate-50/70 p-3 flex flex-col justify-between"
                    >
                      <div className="flex items-center gap-2">
                        <span
                          className="w-2.5 h-2.5 rounded-full shrink-0"
                          style={{ backgroundColor: corCategoria(cat.categoria) }}
                        />
                        <span className="text-xs font-semibold text-slate-700 leading-tight">{cat.categoria}</span>
                      </div>
                      <div className="text-lg font-extrabold text-[#1E2C3E] mt-2 font-mono">{cat.total}</div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Barra de ações inferiores (Slide 3) */}
            <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
              <button
                onClick={() => {
                  setAbrirImportacao(false);
                  setAba('pontos');
                }}
                className="px-5 py-2.5 rounded-xl bg-white border border-slate-300 hover:border-[#1E2C3E] text-sm font-semibold text-[#1E2C3E] shadow-xs transition cursor-pointer"
              >
                Lista de Pontos & Mapa
              </button>

              <div className="flex flex-wrap items-center gap-3">
                <button
                  onClick={() => {
                    setAbrirImportacao(true);
                    setAba('pontos');
                  }}
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#0088CC] hover:bg-[#0074AD] text-white text-sm font-semibold shadow-xs transition cursor-pointer"
                >
                  <Upload className="w-4 h-4" />
                  Adicionar Importações (+)
                </button>
                <button
                  onClick={() => setAba('curadoria')}
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#E04428] hover:bg-[#C8381E] text-white text-sm font-semibold shadow-xs transition cursor-pointer"
                >
                  <Plus className="w-4 h-4" />
                  Adicionar Mostra (+)
                </button>
              </div>
            </div>
          </div>
        )}

        {aba === 'pontos' && (
          <PointsTab cidade={cidadeAtual} abrirImportacaoInicial={abrirImportacao} onChanged={carregarResumo} />
        )}
        {aba === 'grupos' && <GroupsTab cidade={cidadeAtual} onChanged={carregarResumo} />}
        {aba === 'curadoria' && <CuratorshipTab cidade={cidadeAtual} onChanged={carregarResumo} />}
        {aba === 'programacao' && <ScheduleTab cidade={cidadeAtual} />}
        {aba === 'parceiros' && <PartnersTab cidade={cidadeAtual} />}
        {aba === 'pesquisas' && <SurveysQuizTab cidade={cidadeAtual} />}
        {aba === 'pontuacao' && <ScoringSystemTab />}
      </main>
    </div>
  );
};

function formatarDataPt(iso?: string): string {
  if (!iso) return '—';
  const parts = iso.slice(0, 10).split('-');
  if (parts.length !== 3) return iso;
  const meses = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];
  const m = Number(parts[1]) - 1;
  return `${parts[2]} de ${meses[m] || parts[1]} de ${parts[0]}`;
}
