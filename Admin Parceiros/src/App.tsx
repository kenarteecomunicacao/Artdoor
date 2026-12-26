import React, { useCallback, useEffect, useState } from 'react';
import {
  Ticket,
  Gift,
  MapPin,
  Printer,
  LogOut,
  CheckCircle2,
  AlertCircle,
  Upload,
  Plus,
  ShieldCheck,
} from 'lucide-react';
import { api, getToken, setToken, uploadArte } from './api';
import { SelectPointsMap, type PontoDisponivel } from './components/SelectPointsMap';
import { PreviewCard3D } from './components/PreviewCard3D';

type Aba = 'vouchers' | 'premios' | 'pontos' | 'relatorios';

export const App: React.FC = () => {
  const [parceiro, setParceiro] = useState<any>(null);
  const [checando, setChecando] = useState(true);
  const [modoAuth, setModoAuth] = useState<'login' | 'cadastro'>('login');
  const [authErro, setAuthErro] = useState('');
  const [loginForm, setLoginForm] = useState({ email: 'parcerias@tca.ba.gov.br', senha: 'artdoor2026' });
  const [cadForm, setCadForm] = useState({ nome: '', tipo_nome: 'Teatro', email: '', senha: '', telefone: '' });

  const [aba, setAba] = useState<Aba>('vouchers');
  const [resumo, setResumo] = useState<any>(null);
  const [vouchers, setVouchers] = useState<any[]>([]);
  const [codigoInput, setCodigoInput] = useState('');
  const [voucherResult, setVoucherResult] = useState<any>(null);

  const [rodadaSel, setRodadaSel] = useState<number>(0);
  const [pontosMapa, setPontosMapa] = useState<PontoDisponivel[]>([]);
  const [pontosSel, setPontosSel] = useState<number[]>([]);
  const [anuncioTitulo, setAnuncioTitulo] = useState('');
  const [criativoUrl, setCriativoUrl] = useState('');
  const [ctaUrl, setCtaUrl] = useState('https://www.artdoor.com.br');

  const [novoPremio, setNovoPremio] = useState({ rodada_id: '', nome: '', descricao: '', percentual_troca: 70 });
  const [msg, setMsg] = useState('');
  const [erro, setErro] = useState('');

  useEffect(() => {
    async function boot() {
      if (!getToken()) {
        setChecando(false);
        return;
      }
      try {
        const res = await api('/api/parceiros-portal/resumo');
        setParceiro(res.parceiro);
        setResumo(res);
      } catch {
        setToken(null);
      } finally {
        setChecando(false);
      }
    }
    boot();
  }, []);

  const carregarDados = useCallback(async () => {
    if (!parceiro) return;
    const [res, vs] = await Promise.all([
      api('/api/parceiros-portal/resumo'),
      api('/api/parceiros-portal/vouchers'),
    ]);
    setResumo(res);
    setVouchers(vs);
    const rid = rodadaSel || res.rodadas?.[0]?.id || 0;
    if (!rodadaSel && rid) setRodadaSel(rid);
    if (rid) {
      const m = await api(`/api/parceiros-portal/mapa-disponibilidade?rodada_id=${rid}`);
      setPontosMapa(m.pontos || []);
    }
  }, [parceiro, rodadaSel]);

  useEffect(() => {
    carregarDados();
  }, [carregarDados]);

  async function handleLogin(e: React.FormEvent) {
    e.preventDefault();
    setAuthErro('');
    try {
      const res = await api('/api/parceiros-portal/login', { method: 'POST', body: JSON.stringify(loginForm) });
      setToken(res.token);
      setParceiro(res.parceiro);
    } catch (err: any) {
      setAuthErro(err.message);
    }
  }

  async function handleCadastro(e: React.FormEvent) {
    e.preventDefault();
    setAuthErro('');
    try {
      const res = await api('/api/parceiros-portal/cadastro', { method: 'POST', body: JSON.stringify(cadForm) });
      setToken(res.token);
      setParceiro(res.parceiro);
    } catch (err: any) {
      setAuthErro(err.message);
    }
  }

  async function validarVoucher(e: React.FormEvent) {
    e.preventDefault();
    setErro('');
    setMsg('');
    setVoucherResult(null);
    try {
      const res = await api('/api/parceiros-portal/vouchers/validar', {
        method: 'POST',
        body: JSON.stringify({ codigo: codigoInput }),
      });
      setVoucherResult(res);
      setCodigoInput('');
      await carregarDados();
    } catch (err: any) {
      setErro(err.message);
    }
  }

  async function cadastrarPremio(e: React.FormEvent) {
    e.preventDefault();
    setErro('');
    setMsg('');
    try {
      await api('/api/parceiros-portal/premios', {
        method: 'POST',
        body: JSON.stringify({
          ...novoPremio,
          mostra_id: resumo.mostra.id,
          rodada_id: novoPremio.rodada_id ? Number(novoPremio.rodada_id) : null,
        }),
      });
      setNovoPremio({ rodada_id: '', nome: '', descricao: '', percentual_troca: 70 });
      setMsg('Produto cultural cadastrado! Sua cota de pontos de contrapartida foi atualizada automaticamente.');
      await carregarDados();
    } catch (err: any) {
      setErro(err.message);
    }
  }

  const togglePonto = useCallback((id: number) => {
    setPontosSel((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  }, []);

  async function alocarContrapartida(e: React.FormEvent) {
    e.preventDefault();
    setErro('');
    setMsg('');
    try {
      await api('/api/parceiros-portal/alocar-pontos', {
        method: 'POST',
        body: JSON.stringify({
          mostra_id: resumo.mostra.id,
          rodada_id: rodadaSel,
          premio_id: resumo.premios?.[0]?.id || null,
          pontos_ids: pontosSel,
          anuncio_titulo: anuncioTitulo,
          criativo_url: criativoUrl,
          cta_url: ctaUrl,
        }),
      });
      setPontosSel([]);
      setAnuncioTitulo('');
      setMsg('Pontos de permuta alocados com sucesso! Eles já foram bloqueados no Portal do Anunciante e enviados para aprovação.');
      await carregarDados();
    } catch (err: any) {
      setErro(err.message);
    }
  }

  if (checando) {
    return <div className="min-h-screen flex items-center justify-center text-sm text-slate-500">Carregando Portal...</div>;
  }

  if (!parceiro) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-[#F4F6F9] via-white to-[#FFF7ED] flex items-center justify-center p-6">
        <div className="max-w-4xl w-full bg-white rounded-3xl shadow-xl border border-slate-200 overflow-hidden grid md:grid-cols-2">
          <div className="p-10 bg-[#1E2C3E] text-white flex flex-col justify-between">
            <div>
              <img src="/logotipo-slogan-color.png" alt="Artdoor" className="h-14 bg-white rounded-2xl p-2.5 object-contain" />
              <div className="mt-8 inline-flex items-center gap-2 px-3 py-1 rounded-full bg-amber-400/20 text-[#F7C631] text-xs font-bold">
                PORTAL DO PARCEIRO CULTURAL
              </div>
              <h1 className="text-3xl font-black mt-3 leading-tight">
                Teatros, cinemas, livrarias e casas de show conectados à cidade.
              </h1>
              <p className="text-sm text-slate-300 mt-3 leading-relaxed">
                Cadastre prêmios culturais por rodada, escolha seus pontos de divulgação de contrapartida no mapa e
                valide os vouchers dos ganhadores direto na bilheteria.
              </p>
            </div>
            <div className="text-xs text-slate-400 pt-6 border-t border-white/10">
              Permuta cultural inteligente • KEN
            </div>
          </div>

          <div className="p-8 sm:p-10">
            <div className="flex bg-slate-100 rounded-xl p-1 mb-6 text-xs font-bold">
              <button
                onClick={() => setModoAuth('login')}
                className={`flex-1 py-2 rounded-lg cursor-pointer ${
                  modoAuth === 'login' ? 'bg-[#1E2C3E] text-white' : 'text-slate-600'
                }`}
              >
                Acessar Portal
              </button>
              <button
                onClick={() => setModoAuth('cadastro')}
                className={`flex-1 py-2 rounded-lg cursor-pointer ${
                  modoAuth === 'cadastro' ? 'bg-[#1E2C3E] text-white' : 'text-slate-600'
                }`}
              >
                Cadastrar Parceiro
              </button>
            </div>

            {modoAuth === 'login' ? (
              <form onSubmit={handleLogin} className="space-y-4">
                <div>
                  <label className="block text-xs font-bold uppercase text-slate-600 mb-1">E-mail do Parceiro</label>
                  <input
                    required
                    type="email"
                    value={loginForm.email}
                    onChange={(e) => setLoginForm({ ...loginForm, email: e.target.value })}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold uppercase text-slate-600 mb-1">Senha</label>
                  <input
                    required
                    type="password"
                    value={loginForm.senha}
                    onChange={(e) => setLoginForm({ ...loginForm, senha: e.target.value })}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm"
                  />
                </div>
                {authErro && <div className="text-xs text-[#E04428] bg-red-50 border border-red-200 rounded-xl p-3">{authErro}</div>}
                <button
                  type="submit"
                  className="w-full py-3 rounded-xl bg-[#E04428] hover:bg-[#C8381E] text-white font-bold text-sm cursor-pointer"
                >
                  Entrar no Portal do Parceiro
                </button>
                <p className="text-xs text-slate-400 text-center">
                  Conta demo (Teatro Castro Alves): <span className="font-mono text-slate-600">parcerias@tca.ba.gov.br</span> /{' '}
                  <span className="font-mono text-slate-600">artdoor2026</span>
                </p>
              </form>
            ) : (
              <form onSubmit={handleCadastro} className="space-y-3">
                <input
                  required
                  placeholder="Nome do espaço / parceiro *"
                  value={cadForm.nome}
                  onChange={(e) => setCadForm({ ...cadForm, nome: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
                />
                <select
                  value={cadForm.tipo_nome}
                  onChange={(e) => setCadForm({ ...cadForm, tipo_nome: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
                >
                  {['Teatro', 'Cinema', 'Circo', 'Casa de Show', 'Livraria', 'Sebo', 'Museu / Centro Cultural'].map((t) => (
                    <option key={t} value={t}>{t}</option>
                  ))}
                </select>
                <input
                  required
                  type="email"
                  placeholder="E-mail *"
                  value={cadForm.email}
                  onChange={(e) => setCadForm({ ...cadForm, email: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
                />
                <input
                  required
                  type="password"
                  placeholder="Crie uma senha *"
                  value={cadForm.senha}
                  onChange={(e) => setCadForm({ ...cadForm, senha: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
                />
                {authErro && <div className="text-xs text-[#E04428] bg-red-50 border border-red-200 rounded-xl p-3">{authErro}</div>}
                <button
                  type="submit"
                  className="w-full py-2.5 rounded-xl bg-[#0088CC] text-white font-bold text-sm cursor-pointer"
                >
                  Cadastrar Parceiro Cultural
                </button>
              </form>
            )}
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen flex flex-col bg-[#F4F6F9]">
      <header className="bg-[#1E2C3E] text-white sticky top-0 z-30 shadow-sm no-print">
        <div className="max-w-7xl mx-auto px-5 py-3.5 flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <img src="/logo-color.png" alt="Artdoor" className="h-9 bg-white rounded-lg p-1" />
            <div>
              <div className="font-extrabold text-base leading-none">{resumo?.parceiro?.nome || parceiro.nome}</div>
              <div className="text-[11px] text-slate-300 mt-0.5">
                Portal do Parceiro Cultural • Cota: <strong>{resumo?.cota?.saldo_disponivel ?? 0}</strong> de{' '}
                {resumo?.cota?.cota_total ?? 0} pontos livres
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {(
              [
                ['vouchers', `Validar Vouchers (${vouchers.length})`, <Ticket className="w-4 h-4" />],
                ['premios', `Prêmios (${resumo?.premios?.length ?? 0})`, <Gift className="w-4 h-4" />],
                ['pontos', 'Mapa de Permuta', <MapPin className="w-4 h-4" />],
                ['relatorios', 'Relatório (PDF)', <Printer className="w-4 h-4" />],
              ] as Array<[Aba, string, React.ReactNode]>
            ).map(([id, label, icon]) => (
              <button
                key={id}
                onClick={() => setAba(id)}
                className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold cursor-pointer transition ${
                  aba === id ? 'bg-[#E04428] text-white' : 'text-slate-300 hover:bg-white/10'
                }`}
              >
                {icon}
                <span>{label}</span>
              </button>
            ))}

            <button
              onClick={() => {
                setToken(null);
                setParceiro(null);
              }}
              className="ml-2 p-2 rounded-xl bg-white/10 hover:bg-white/20 cursor-pointer"
              title="Sair"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        </div>
      </header>

      <main className="max-w-7xl w-full mx-auto px-5 py-7 flex-1 space-y-5">
        {msg && (
          <div className="no-print flex items-center gap-2 text-xs font-semibold text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-xl px-4 py-3">
            <CheckCircle2 className="w-4 h-4" /> {msg}
          </div>
        )}
        {erro && (
          <div className="no-print flex items-center gap-2 text-xs font-semibold text-[#E04428] bg-red-50 border border-red-200 rounded-xl px-4 py-3">
            <AlertCircle className="w-4 h-4" /> {erro}
          </div>
        )}

        {/* ================= ABA 1: VALIDADOR / BAIXA DE VOUCHERS (BILHETERIA) ================= */}
        {aba === 'vouchers' && (
          <div className="grid lg:grid-cols-12 gap-6">
            <div className="lg:col-span-5 bg-white rounded-2xl border border-slate-200 p-6 space-y-4 h-fit">
              <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-amber-50 text-amber-900 text-xs font-extrabold">
                <Ticket className="w-4 h-4 text-[#E04428]" /> BILHETERIA / BALCÃO
              </div>
              <h2 className="text-xl font-black text-[#1E2C3E]">Validar & Dar Baixa em Voucher</h2>
              <p className="text-xs text-slate-500">
                Digite ou escaneie o código apresentado pelo ganhador no App Artdoor para confirmar a entrega e bloquear
                uso duplicado.
              </p>

              <form onSubmit={validarVoucher} className="space-y-3">
                <input
                  required
                  value={codigoInput}
                  onChange={(e) => setCodigoInput(e.target.value.toUpperCase())}
                  placeholder="Ex.: ART-897539"
                  className="w-full px-4 py-3 rounded-xl border-2 border-slate-300 focus:border-[#E04428] outline-none text-lg font-mono font-black tracking-widest uppercase text-center"
                />
                <button
                  type="submit"
                  className="w-full py-3 rounded-xl bg-[#E04428] hover:bg-[#C8381E] text-white font-extrabold text-sm cursor-pointer"
                >
                  VALIDAR E BAIXAR PRÊMIO
                </button>
              </form>

              {voucherResult && (
                <div className="rounded-2xl bg-emerald-50 border-2 border-emerald-300 p-4 space-y-1 text-center">
                  <ShieldCheck className="w-8 h-8 text-emerald-600 mx-auto" />
                  <div className="font-black text-emerald-900">{voucherResult.mensagem}</div>
                  <div className="text-xs text-emerald-800">
                    Código <strong>{voucherResult.codigo_voucher}</strong> • {voucherResult.premio_nome}
                  </div>
                  <div className="text-xs text-emerald-700">Ganhador (LGPD): {voucherResult.ganhador_mascarado}</div>
                </div>
              )}
            </div>

            <div className="lg:col-span-7 bg-white rounded-2xl border border-slate-200 p-6">
              <h3 className="font-extrabold text-base text-[#1E2C3E] mb-4">
                Vouchers Resgatados dos Seus Prêmios ({vouchers.length})
              </h3>
              {vouchers.length === 0 ? (
                <p className="text-sm text-slate-400 text-center py-10">Nenhum voucher resgatado ainda.</p>
              ) : (
                <div className="divide-y divide-slate-100">
                  {vouchers.map((v) => (
                    <div key={v.id} className="py-3 flex flex-wrap items-center justify-between gap-2 text-sm">
                      <div>
                        <div className="font-mono font-black text-[#1E2C3E]">{v.codigo_voucher}</div>
                        <div className="text-xs text-slate-600">
                          {v.premio_nome} • Ganhador: <strong>{v.ganhador_mascarado}</strong>
                        </div>
                      </div>
                      <div className="flex items-center gap-2">
                        <span
                          className={`px-2.5 py-1 rounded-full text-xs font-bold ${
                            v.status === 'UTILIZADO'
                              ? 'bg-emerald-100 text-emerald-800'
                              : 'bg-amber-100 text-amber-800'
                          }`}
                        >
                          {v.status}
                        </span>
                        {v.status !== 'UTILIZADO' && (
                          <button
                            onClick={() => setCodigoInput(v.codigo_voucher)}
                            className="text-xs font-bold text-[#0088CC] hover:underline cursor-pointer"
                          >
                            Preencher
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}

        {/* ================= ABA 2: PRÊMIOS CULTURAIS & COTA ================= */}
        {aba === 'premios' && resumo && (
          <div className="grid md:grid-cols-2 gap-6">
            <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-4">
              <div className="rounded-xl bg-[#1E2C3E] text-white p-4">
                <div className="text-xs text-[#F7C631] font-bold uppercase">Cota de Contrapartida (Permuta)</div>
                <div className="text-2xl font-black mt-1">
                  {resumo.cota.saldo_disponivel} pontos disponíveis
                </div>
                <div className="text-xs text-slate-300 mt-0.5">
                  Regra vigente: {resumo.cota.pontos_por_premio} pontos por produto cultural • Total liberado: {resumo.cota.cota_total} pts
                </div>
              </div>

              <h3 className="font-extrabold text-sm text-[#1E2C3E]">Prêmios Disponibilizados ({resumo.premios.length})</h3>
              <div className="divide-y divide-slate-100">
                {resumo.premios.map((pr: any) => (
                  <div key={pr.id} className="py-2.5 text-sm">
                    <div className="font-bold text-[#1E2C3E]">{pr.nome}</div>
                    <div className="text-xs text-slate-500">
                      {pr.rodada_codigo ? `Rodada ${pr.rodada_codigo}` : 'Prêmio da Mostra'} • Troca: {pr.percentual_troca}% pts
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <form onSubmit={cadastrarPremio} className="bg-white rounded-2xl border border-slate-200 p-5 space-y-3 h-fit">
              <h3 className="font-extrabold text-sm text-[#1E2C3E] flex items-center gap-1.5">
                <Plus className="w-4 h-4 text-[#E04428]" /> Disponibilizar Novo Produto Cultural
              </h3>
              <input
                required
                placeholder="Ex.: Par de Ingressos — Espetáculo de Dança *"
                value={novoPremio.nome}
                onChange={(e) => setNovoPremio({ ...novoPremio, nome: e.target.value })}
                className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
              />
              <select
                value={novoPremio.rodada_id}
                onChange={(e) => setNovoPremio({ ...novoPremio, rodada_id: e.target.value })}
                className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
              >
                <option value="">Selecione a Rodada...</option>
                {(resumo.rodadas || []).map((r: any) => (
                  <option key={r.id} value={r.id}>Rodada {r.codigo} ({r.data_inicio} a {r.data_fim})</option>
                ))}
              </select>
              <textarea
                rows={2}
                placeholder="Instruções de uso / retirada na bilheteria"
                value={novoPremio.descricao}
                onChange={(e) => setNovoPremio({ ...novoPremio, descricao: e.target.value })}
                className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
              />
              <button
                type="submit"
                className="w-full py-2.5 rounded-xl bg-[#0088CC] hover:bg-[#0074AD] text-white font-bold text-sm cursor-pointer"
              >
                Cadastrar Prêmio e Liberar +{resumo.cota.pontos_por_premio} Pontos
              </button>
            </form>
          </div>
        )}

        {/* ================= ABA 3: MAPA DE PERMUTA + PRÉVIA 3D ================= */}
        {aba === 'pontos' && resumo && (
          <div className="grid lg:grid-cols-12 gap-6">
            <div className="lg:col-span-8 bg-white rounded-2xl border border-slate-200 p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="text-base font-extrabold text-[#1E2C3E]">
                    Escolha até {resumo.cota.cota_total} Pontos de Contrapartida no Mapa
                  </h2>
                  <p className="text-xs text-slate-500">
                    Inventário unificado: pontos escolhidos aqui ficam bloqueados automaticamente para anunciantes pagos.
                  </p>
                </div>
                <select
                  value={rodadaSel}
                  onChange={(e) => setRodadaSel(Number(e.target.value))}
                  className="px-3 py-1.5 rounded-xl border border-slate-300 text-xs font-mono font-bold"
                >
                  {(resumo.rodadas || []).map((r: any) => (
                    <option key={r.id} value={r.id}>Rodada {r.codigo}</option>
                  ))}
                </select>
              </div>

              <div className="flex items-center justify-between text-xs">
                <span>Selecionados: <strong className="text-[#0088CC]">{pontosSel.length}</strong> / {resumo.cota.cota_total}</span>
                <button
                  type="button"
                  onClick={() => {
                    const livres = pontosMapa
                      .filter((p) => p.disponibilidade === 'disponivel' && !pontosSel.includes(p.id))
                      .slice(0, Math.max(0, resumo.cota.cota_total - pontosSel.length))
                      .map((p) => p.id);
                    setPontosSel((prev) => [...prev, ...livres]);
                  }}
                  className="px-3 py-1.5 rounded-lg bg-[#0088CC] text-white font-bold cursor-pointer"
                >
                  Preencher minha cota ({resumo.cota.cota_total} pts)
                </button>
              </div>

              <SelectPointsMap pontos={pontosMapa} selecionados={pontosSel} onTogglePonto={togglePonto} />
            </div>

            <form onSubmit={alocarContrapartida} className="lg:col-span-4 bg-white rounded-2xl border border-slate-200 p-5 space-y-4 h-fit">
              <h3 className="font-extrabold text-base text-[#1E2C3E]">Anúncio do Parceiro (Verso)</h3>
              <PreviewCard3D
                anuncioTitulo={anuncioTitulo}
                criativoUrl={criativoUrl}
                ctaUrl={ctaUrl}
                marca={resumo.parceiro.nome}
                selo="PARCEIRO CULTURAL"
              />
              <input
                required
                placeholder="Chamada cultural (ex.: Temporada de Teatro) *"
                value={anuncioTitulo}
                onChange={(e) => setAnuncioTitulo(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
              />
              <input
                placeholder="Site ou bilheteria online"
                value={ctaUrl}
                onChange={(e) => setCtaUrl(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
              />
              <label className="flex items-center justify-center gap-2 border-2 border-dashed border-slate-300 rounded-xl py-3 text-xs font-bold text-[#0088CC] cursor-pointer">
                <Upload className="w-4 h-4" />
                <span>{criativoUrl ? 'Arte enviada ✓' : 'Enviar Arte do Parceiro'}</span>
                <input
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={async (e) => {
                    const f = e.target.files?.[0];
                    if (!f) return;
                    const res = await uploadArte(f);
                    setCriativoUrl(res.url);
                  }}
                />
              </label>
              <button
                type="submit"
                className="w-full py-3 rounded-xl bg-[#E04428] hover:bg-[#C8381E] text-white font-extrabold text-sm cursor-pointer"
              >
                CONFIRMAR PERMUTA DE PONTOS
              </button>
            </form>
          </div>
        )}

        {/* ================= ABA 4: RELATÓRIO EM PDF ================= */}
        {aba === 'relatorios' && resumo && (
          <div className="bg-white rounded-2xl border border-slate-200 p-6 space-y-5">
            <div className="flex items-center justify-between border-b border-slate-200 pb-4">
              <div>
                <h2 className="text-xl font-extrabold text-[#1E2C3E]">Relatório da Parceria Cultural — {resumo.parceiro.nome}</h2>
                <p className="text-xs text-slate-500">
                  Vigência do contrato: {resumo.parceiro.data_assinatura || '—'} até {resumo.parceiro.data_renovacao || '—'} • Dados agregados (LGPD)
                </p>
              </div>
              <button
                onClick={() => window.print()}
                className="no-print inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#1E2C3E] text-white text-xs font-bold cursor-pointer"
              >
                <Printer className="w-4 h-4" /> Baixar Relatório em PDF
              </button>
            </div>

            <div className="grid sm:grid-cols-4 gap-4 text-center">
              <div className="bg-slate-50 rounded-xl p-4">
                <div className="text-2xl font-black text-[#1E2C3E]">{resumo.premios.length}</div>
                <div className="text-xs text-slate-500">Prêmios Ofertados</div>
              </div>
              <div className="bg-slate-50 rounded-xl p-4">
                <div className="text-2xl font-black text-[#0088CC]">{resumo.cota.pontos_alocados}</div>
                <div className="text-xs text-slate-500">Pontos Divulgados</div>
              </div>
              <div className="bg-slate-50 rounded-xl p-4">
                <div className="text-2xl font-black text-[#E04428]">{vouchers.length}</div>
                <div className="text-xs text-slate-500">Vouchers Resgatados</div>
              </div>
              <div className="bg-slate-50 rounded-xl p-4">
                <div className="text-2xl font-black text-emerald-600">
                  {vouchers.filter((v) => v.status === 'UTILIZADO').length}
                </div>
                <div className="text-xs text-slate-500">Validados na Bilheteria</div>
              </div>
            </div>
          </div>
        )}
      </main>
    </div>
  );
};

export default App;
