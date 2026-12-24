import React, { useEffect, useState, useCallback } from 'react';
import {
  Trophy,
  ShieldCheck,
  Settings2,
  Bell,
  Plus,
  CheckCircle2,
  Search,
  Send,
} from 'lucide-react';
import { api } from '../api';
import type { Configuracao, ExtratoItem, RegraPontuacao, UsuarioAdmin } from '../types';

export const ScoringSystemTab: React.FC = () => {
  const [sub, setSub] = useState<'pontuacao' | 'auditoria' | 'config' | 'sistema'>('pontuacao');
  const [regras, setRegras] = useState<RegraPontuacao[]>([]);
  const [extrato, setExtrato] = useState<ExtratoItem[]>([]);
  const [configs, setConfigs] = useState<Configuracao[]>([]);
  const [usuarios, setUsuarios] = useState<UsuarioAdmin[]>([]);
  const [logs, setLogs] = useState<any[]>([]);

  const [buscaAud, setBuscaAud] = useState('');
  const [statusAud, setStatusAud] = useState('TODOS');
  const [msg, setMsg] = useState('');

  const [novaRegra, setNovaRegra] = useState({
    nome: '',
    descricao: '',
    pontos: 25,
    tipo: 'quiz',
    vigencia_futura: 'Próxima rodada',
  });

  const [novoAdmin, setNovoAdmin] = useState({ nome: '', email: '', senha: '', perfil: 'curador' });
  const [disparo, setDisparo] = useState({ canal: 'PUSH', titulo: '', destinatario: 'Todos os jogadores (Salvador)', mensagem: '' });

  const carregar = useCallback(async () => {
    const qs = new URLSearchParams({ busca: buscaAud, status: statusAud });
    const [r, ex, cf, us, lg] = await Promise.all([
      api<RegraPontuacao[]>('/api/regras-pontuacao'),
      api<ExtratoItem[]>(`/api/auditoria/extrato?${qs.toString()}`),
      api<Configuracao[]>('/api/configuracoes'),
      api<UsuarioAdmin[]>('/api/sistema/usuarios'),
      api<any[]>('/api/sistema/logs'),
    ]);
    setRegras(r);
    setExtrato(ex);
    setConfigs(cf);
    setUsuarios(us);
    setLogs(lg);
  }, [buscaAud, statusAud]);

  useEffect(() => {
    carregar();
  }, [carregar]);

  async function atualizarRegra(regra: RegraPontuacao) {
    await api(`/api/regras-pontuacao/${regra.id}`, {
      method: 'PUT',
      body: JSON.stringify(regra),
    });
    setMsg(`Regra "${regra.nome}" atualizada (vigência: ${regra.vigencia_futura}).`);
    await carregar();
  }

  async function adicionarRegra(e: React.FormEvent) {
    e.preventDefault();
    await api('/api/regras-pontuacao', { method: 'POST', body: JSON.stringify(novaRegra) });
    setNovaRegra({ nome: '', descricao: '', pontos: 25, tipo: 'quiz', vigencia_futura: 'Próxima rodada' });
    setMsg('Nova ação pontuável adicionada!');
    await carregar();
  }

  async function salvarConfigs(e: React.FormEvent) {
    e.preventDefault();
    const payload: Record<string, string> = {};
    for (const c of configs) payload[c.chave] = c.valor;
    await api('/api/configuracoes', { method: 'PUT', body: JSON.stringify(payload) });
    setMsg('Configurações globais salvas com sucesso!');
    await carregar();
  }

  async function criarAdmin(e: React.FormEvent) {
    e.preventDefault();
    await api('/api/sistema/usuarios', { method: 'POST', body: JSON.stringify(novoAdmin) });
    setNovoAdmin({ nome: '', email: '', senha: '', perfil: 'curador' });
    setMsg('Usuário administrativo criado!');
    await carregar();
  }

  async function enviarDisparo(e: React.FormEvent) {
    e.preventDefault();
    await api('/api/sistema/disparar', { method: 'POST', body: JSON.stringify(disparo) });
    setDisparo({ ...disparo, titulo: '', mensagem: '' });
    setMsg('Disparo registrado no log do sistema!');
    await carregar();
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-[#1E2C3E]">Pontuação, Auditoria & Sistema</h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Motor de pontuação flexível (2× no 1º clique válido), Extrato Auditável (Ledger), parâmetros comerciais e Push/Auth/Mail.
          </p>
        </div>
        <div className="inline-flex bg-white border border-slate-200 rounded-xl p-1 gap-1 text-xs font-semibold">
          {(
            [
              ['pontuacao', 'Regras de Pontuação'],
              ['auditoria', 'Auditoria (Ledger)'],
              ['config', 'Parâmetros Globais'],
              ['sistema', 'Sistema (Push/Auth/Mail)'],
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

      {/* REGRAS DE PONTUAÇÃO */}
      {sub === 'pontuacao' && (
        <div className="grid lg:grid-cols-3 gap-5">
          <div className="lg:col-span-2 bg-white rounded-2xl border border-slate-200 overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-100 flex items-center justify-between">
              <h3 className="font-bold text-sm text-[#1E2C3E] flex items-center gap-2">
                <Trophy className="w-4 h-4 text-[#F59E0B]" /> Ações Pontuáveis ({regras.length})
              </h3>
              <span className="text-[11px] text-slate-500">Alterações vigoram na próxima rodada/Mostra</span>
            </div>
            <div className="divide-y divide-slate-100">
              {regras.map((r) => (
                <div key={r.id} className="p-4 flex flex-wrap items-center justify-between gap-3">
                  <div className="min-w-0 flex-1">
                    <div className="font-semibold text-sm text-[#1E2C3E] flex items-center gap-2">
                      <span>{r.nome}</span>
                      <span className="px-2 py-0.5 rounded bg-slate-100 text-[10px] font-mono uppercase text-slate-600">
                        {r.tipo}
                      </span>
                    </div>
                    <p className="text-xs text-slate-500 mt-0.5">{r.descricao}</p>
                  </div>
                  <div className="flex items-center gap-2">
                    <div className="text-right">
                      <label className="block text-[10px] text-slate-400">Pts</label>
                      <input
                        type="number"
                        value={r.pontos}
                        onChange={(e) =>
                          setRegras((prev) =>
                            prev.map((item) => (item.id === r.id ? { ...item, pontos: Number(e.target.value) } : item))
                          )
                        }
                        className="w-16 px-2 py-1 rounded-lg border border-slate-300 text-xs font-mono text-center"
                      />
                    </div>
                    <div className="text-right">
                      <label className="block text-[10px] text-slate-400">1º Clique</label>
                      <input
                        type="number"
                        step="0.5"
                        value={r.multiplicador_primeiro_clique}
                        onChange={(e) =>
                          setRegras((prev) =>
                            prev.map((item) =>
                              item.id === r.id ? { ...item, multiplicador_primeiro_clique: Number(e.target.value) } : item
                            )
                          )
                        }
                        className="w-14 px-2 py-1 rounded-lg border border-slate-300 text-xs font-mono text-center"
                      />
                    </div>
                    <button
                      onClick={() => atualizarRegra(r)}
                      className="mt-3.5 px-3 py-1.5 rounded-lg bg-[#0088CC] hover:bg-[#0074AD] text-white text-xs font-semibold cursor-pointer"
                    >
                      Salvar
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Botão (+) nova ação dinâmica (Quiz / Pesquisa / Missão) */}
          <div className="bg-white rounded-2xl border border-slate-200 p-5 h-fit">
            <h3 className="font-bold text-sm text-[#1E2C3E] flex items-center gap-2 mb-3">
              <Plus className="w-4 h-4 text-[#E04428]" /> Nova Ação Pontuável (+)
            </h3>
            <p className="text-xs text-slate-500 mb-4">
              Crie dinamicamente Quizzes culturais, Pesquisas de perfil ou Missões/Códigos de eventos.
            </p>
            <form onSubmit={adicionarRegra} className="space-y-3">
              <input
                required
                placeholder="Nome da ação (ex.: Quiz Semana da Poesia)"
                value={novaRegra.nome}
                onChange={(e) => setNovaRegra({ ...novaRegra, nome: e.target.value })}
                className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
              />
              <select
                value={novaRegra.tipo}
                onChange={(e) => setNovaRegra({ ...novaRegra, tipo: e.target.value })}
                className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
              >
                <option value="quiz">Quiz Cultural</option>
                <option value="pesquisa">Pesquisa Geográfica / Perfil</option>
                <option value="missao">Missão / Check-in em Evento</option>
              </select>
              <input
                type="number"
                required
                placeholder="Pontuação"
                value={novaRegra.pontos}
                onChange={(e) => setNovaRegra({ ...novaRegra, pontos: Number(e.target.value) })}
                className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm font-mono"
              />
              <textarea
                rows={2}
                placeholder="Descrição / regra"
                value={novaRegra.descricao}
                onChange={(e) => setNovaRegra({ ...novaRegra, descricao: e.target.value })}
                className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
              />
              <button
                type="submit"
                className="w-full py-2.5 rounded-xl bg-[#E04428] hover:bg-[#C8381E] text-white text-sm font-semibold cursor-pointer"
              >
                ADICIONAR AÇÃO (+)
              </button>
            </form>
          </div>
        </div>
      )}

      {/* AUDITORIA / LEDGER */}
      {sub === 'auditoria' && (
        <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
          <div className="p-4 border-b border-slate-100 flex flex-wrap items-center justify-between gap-3">
            <h3 className="font-bold text-sm text-[#1E2C3E] flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-emerald-600" /> Extrato Auditável de Pontuação (Ledger)
            </h3>
            <div className="flex items-center gap-2">
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  value={buscaAud}
                  onChange={(e) => setBuscaAud(e.target.value)}
                  placeholder="Filtrar usuário, link ou evento..."
                  className="pl-8 pr-3 py-1.5 rounded-lg border border-slate-300 text-xs"
                />
              </div>
              <select
                value={statusAud}
                onChange={(e) => setStatusAud(e.target.value)}
                className="px-2.5 py-1.5 rounded-lg border border-slate-300 text-xs"
              >
                <option value="TODOS">Todos os status</option>
                <option value="VALIDO">Apenas Válidos</option>
                <option value="BLOQUEADO_ANTIFRAUDE">Bloqueados (Antifraude)</option>
              </select>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 uppercase text-slate-500 border-b border-slate-200">
                <tr>
                  <th className="px-4 py-3">Data/Hora</th>
                  <th className="px-4 py-3">Jogador</th>
                  <th className="px-4 py-3">Evento / Referência</th>
                  <th className="px-4 py-3">Pontos</th>
                  <th className="px-4 py-3">Status / Auditoria</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {extrato.map((item) => (
                  <tr key={item.id} className="hover:bg-slate-50">
                    <td className="px-4 py-3 font-mono text-slate-500 whitespace-nowrap">{item.criado_em}</td>
                    <td className="px-4 py-3">
                      <div className="font-semibold text-[#1E2C3E]">{item.usuario_nome}</div>
                      <div className="text-slate-400">{item.usuario_email}</div>
                    </td>
                    <td className="px-4 py-3">
                      <div className="font-mono font-semibold text-slate-700">{item.tipo_evento}</div>
                      <div className="text-slate-500">{item.referencia}</div>
                    </td>
                    <td className="px-4 py-3 font-mono font-bold text-sm">
                      <span className={item.pontos_delta > 0 ? 'text-emerald-600' : 'text-slate-400'}>
                        {item.pontos_delta > 0 ? `+${item.pontos_delta}` : item.pontos_delta}
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      <span
                        className={`inline-block px-2 py-0.5 rounded-full font-semibold ${
                          item.status === 'VALIDO' ? 'bg-emerald-100 text-emerald-800' : 'bg-red-100 text-red-700'
                        }`}
                      >
                        {item.status}
                      </span>
                      <div className="text-slate-500 mt-0.5">{item.motivo}</div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* CONFIGURAÇÕES GLOBAIS */}
      {sub === 'config' && (
        <form onSubmit={salvarConfigs} className="bg-white rounded-2xl border border-slate-200 p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="font-bold text-sm text-[#1E2C3E] flex items-center gap-2">
              <Settings2 className="w-4 h-4 text-[#0088CC]" /> Parâmetros Globais do Ecossistema ARTDOOR
            </h3>
            <button
              type="submit"
              className="px-5 py-2 rounded-xl bg-[#E04428] hover:bg-[#C8381E] text-white text-sm font-semibold cursor-pointer"
            >
              SALVAR PARÂMETROS
            </button>
          </div>
          <div className="grid md:grid-cols-2 gap-4">
            {configs.map((c) => (
              <div key={c.chave} className="rounded-xl border border-slate-200 p-3.5 bg-slate-50/50">
                <label className="block text-xs font-mono font-bold text-[#1E2C3E]">{c.chave}</label>
                <p className="text-xs text-slate-500 mb-2">{c.descricao}</p>
                <input
                  value={c.valor}
                  onChange={(e) =>
                    setConfigs((prev) =>
                      prev.map((item) => (item.chave === c.chave ? { ...item, valor: e.target.value } : item))
                    )
                  }
                  className="w-full px-3 py-1.5 rounded-lg border border-slate-300 bg-white text-sm font-mono"
                />
              </div>
            ))}
          </div>
        </form>
      )}

      {/* SISTEMA (PUSH, AUTH, MAIL) */}
      {sub === 'sistema' && (
        <div className="grid lg:grid-cols-2 gap-5">
          {/* Push / Mail */}
          <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-4">
            <h3 className="font-bold text-sm text-[#1E2C3E] flex items-center gap-2">
              <Bell className="w-4 h-4 text-[#E04428]" /> Push Notification & Mail
            </h3>
            <form onSubmit={enviarDisparo} className="space-y-3">
              <div className="grid grid-cols-2 gap-2.5">
                <select
                  value={disparo.canal}
                  onChange={(e) => setDisparo({ ...disparo, canal: e.target.value })}
                  className="px-3 py-2 rounded-xl border border-slate-300 text-sm"
                >
                  <option value="PUSH">Push Notification (App)</option>
                  <option value="MAIL">E-mail Transacional</option>
                </select>
                <input
                  value={disparo.destinatario}
                  onChange={(e) => setDisparo({ ...disparo, destinatario: e.target.value })}
                  placeholder="Destinatário / Segmento"
                  className="px-3 py-2 rounded-xl border border-slate-300 text-sm"
                />
              </div>
              <input
                required
                placeholder="Título da notificação ou assunto do e-mail"
                value={disparo.titulo}
                onChange={(e) => setDisparo({ ...disparo, titulo: e.target.value })}
                className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
              />
              <textarea
                required
                rows={2}
                placeholder="Mensagem..."
                value={disparo.mensagem}
                onChange={(e) => setDisparo({ ...disparo, mensagem: e.target.value })}
                className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
              />
              <button
                type="submit"
                className="inline-flex items-center justify-center gap-2 w-full py-2.5 rounded-xl bg-[#0088CC] hover:bg-[#0074AD] text-white text-sm font-semibold cursor-pointer"
              >
                <Send className="w-4 h-4" /> Registrar / Disparar
              </button>
            </form>

            {logs.length > 0 && (
              <div className="pt-3 border-t border-slate-100 space-y-2 max-h-48 overflow-y-auto">
                {logs.map((l) => (
                  <div key={l.id} className="text-xs bg-slate-50 rounded-lg p-2.5 border border-slate-200">
                    <span className="font-mono font-bold text-[#0088CC]">[{l.canal}]</span>{' '}
                    <strong>{l.titulo}</strong> → {l.destinatario}
                    <div className="text-slate-500 mt-0.5">{l.mensagem}</div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Autenticação e Autorização */}
          <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-4">
            <h3 className="font-bold text-sm text-[#1E2C3E]">Autenticação e Autorização (Equipe KEN)</h3>
            <div className="divide-y divide-slate-100">
              {usuarios.map((u) => (
                <div key={u.id} className="py-2 flex items-center justify-between text-xs">
                  <div>
                    <div className="font-semibold text-[#1E2C3E]">{u.nome}</div>
                    <div className="text-slate-500">{u.email}</div>
                  </div>
                  <span className="px-2 py-0.5 rounded-full bg-slate-100 font-mono text-slate-700">{u.perfil}</span>
                </div>
              ))}
            </div>
            <form onSubmit={criarAdmin} className="pt-3 border-t border-slate-100 space-y-2.5">
              <div className="text-xs font-bold uppercase text-slate-500">Novo Usuário Interno</div>
              <input
                required
                placeholder="Nome"
                value={novoAdmin.nome}
                onChange={(e) => setNovoAdmin({ ...novoAdmin, nome: e.target.value })}
                className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
              />
              <div className="grid grid-cols-2 gap-2">
                <input
                  required
                  type="email"
                  placeholder="E-mail"
                  value={novoAdmin.email}
                  onChange={(e) => setNovoAdmin({ ...novoAdmin, email: e.target.value })}
                  className="px-3 py-2 rounded-xl border border-slate-300 text-sm"
                />
                <input
                  required
                  type="password"
                  placeholder="Senha"
                  value={novoAdmin.senha}
                  onChange={(e) => setNovoAdmin({ ...novoAdmin, senha: e.target.value })}
                  className="px-3 py-2 rounded-xl border border-slate-300 text-sm"
                />
              </div>
              <select
                value={novoAdmin.perfil}
                onChange={(e) => setNovoAdmin({ ...novoAdmin, perfil: e.target.value })}
                className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
              >
                <option value="super_admin">Super Admin</option>
                <option value="curador">Curador</option>
                <option value="operador">Operador / Financeiro</option>
              </select>
              <button
                type="submit"
                className="w-full py-2 rounded-xl bg-[#1E2C3E] hover:bg-[#0088CC] text-white text-sm font-semibold cursor-pointer"
              >
                Criar Acesso
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
