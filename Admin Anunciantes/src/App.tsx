import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  MapPin,
  Upload,
  FileText,
  BarChart3,
  Building2,
  LogOut,
  CheckCircle2,
  CreditCard,
  Printer,
  Plus,
  Sparkles,
  AlertCircle,
  Copy,
  Receipt,
} from 'lucide-react';
import { api, getToken, setToken, uploadCriativo } from './api';
import { SelectPointsMap, type PontoDisponivel } from './components/SelectPointsMap';
import { PreviewCard3D } from './components/PreviewCard3D';

type Aba = 'comprar' | 'campanhas' | 'relatorios' | 'clientes';

export const App: React.FC = () => {
  const [conta, setConta] = useState<any>(null);
  const [checando, setChecando] = useState(true);
  const [modoAuth, setModoAuth] = useState<'login' | 'cadastro'>('login');
  const [authErro, setAuthErro] = useState('');

  const [loginForm, setLoginForm] = useState({ email: 'agencia@exemplo.com.br', senha: 'artdoor2026' });
  const [cadForm, setCadForm] = useState({
    tipo: 'anunciante_direto' as 'agencia' | 'anunciante_direto',
    razao_social: '',
    nome_fantasia: '',
    cnpj: '',
    email: '',
    senha: '',
    responsavel: '',
  });

  const [aba, setAba] = useState<Aba>('comprar');
  const [mapaDados, setMapaDados] = useState<any>(null);
  const [clientes, setClientes] = useState<any[]>([]);
  const [campanhas, setCampanhas] = useState<any[]>([]);
  const [relatorio, setRelatorio] = useState<any>(null);

  // Estado do construtor de campanha
  const [tipoPeriodo, setTipoPeriodo] = useState<'mostra_completa' | 'rodadas'>('rodadas');
  const [rodadasSel, setRodadasSel] = useState<number[]>([]);
  const [categoriaFiltro, setCategoriaFiltro] = useState('TODAS');
  const [pontosSel, setPontosSel] = useState<number[]>([]);
  const [clienteSel, setClienteSel] = useState('');
  const [tituloCamp, setTituloCamp] = useState('');
  const [anuncioTitulo, setAnuncioTitulo] = useState('');
  const [criativoUrl, setCriativoUrl] = useState('');
  const [ctaUrl, setCtaUrl] = useState('https://www.artdoor.com.br');
  const [novoCliente, setNovoCliente] = useState({ nome_marca: '', cnpj: '', segmento: '' });
  const [msg, setMsg] = useState('');
  const [erro, setErro] = useState('');

  useEffect(() => {
    async function boot() {
      if (!getToken()) {
        setChecando(false);
        return;
      }
      try {
        const res = await api('/api/anunciantes/me');
        setConta(res.conta);
      } catch {
        setToken(null);
      } finally {
        setChecando(false);
      }
    }
    boot();
  }, []);

  const carregarTudo = useCallback(async () => {
    if (!conta) return;
    const qs = rodadasSel.length > 0 ? `?rodada_ids=${rodadasSel.join(',')}` : '';
    const [m, cl, cp, rel] = await Promise.all([
      api(`/api/anunciantes/mapa-disponibilidade${qs}`),
      api('/api/anunciantes/clientes'),
      api('/api/anunciantes/campanhas'),
      api('/api/anunciantes/relatorios'),
    ]);
    setMapaDados(m);
    setClientes(cl);
    setCampanhas(cp);
    setRelatorio(rel);
    if (rodadasSel.length === 0 && m.rodadas?.length > 0) {
      setRodadasSel([m.rodadas[0].id]);
    }
  }, [conta, rodadasSel]);

  useEffect(() => {
    carregarTudo();
  }, [carregarTudo]);

  async function handleLogin(e: React.FormEvent) {
    e.preventDefault();
    setAuthErro('');
    try {
      const res = await api('/api/anunciantes/login', { method: 'POST', body: JSON.stringify(loginForm) });
      setToken(res.token);
      setConta(res.conta);
    } catch (err: any) {
      setAuthErro(err.message);
    }
  }

  async function handleCadastro(e: React.FormEvent) {
    e.preventDefault();
    setAuthErro('');
    try {
      const res = await api('/api/anunciantes/cadastro', { method: 'POST', body: JSON.stringify(cadForm) });
      setToken(res.token);
      setConta(res.conta);
    } catch (err: any) {
      setAuthErro(err.message);
    }
  }

  const pontosFiltrados: PontoDisponivel[] = useMemo(() => {
    const lista: PontoDisponivel[] = mapaDados?.pontos || [];
    if (categoriaFiltro === 'TODAS') return lista;
    return lista.filter((p) => p.categoria === categoriaFiltro);
  }, [mapaDados, categoriaFiltro]);

  const togglePonto = useCallback((id: number) => {
    setPontosSel((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  }, []);

  function selecionarLote(qtd: number) {
    const livres = pontosFiltrados
      .filter((p) => p.disponibilidade === 'disponivel' && !pontosSel.includes(p.id))
      .slice(0, qtd)
      .map((p) => p.id);
    setPontosSel((prev) => [...prev, ...livres]);
  }

  const regras = mapaDados?.regras_comerciais || {
    valor_padrao_ponto: 50,
    min_pontos_contratacao: 10,
    min_rodadas_contratacao: 1,
    desconto_mostra_completa: 20,
  };
  const qtdRodadasEfetiva =
    tipoPeriodo === 'mostra_completa' ? mapaDados?.rodadas?.length || 13 : rodadasSel.length;
  const desconto = tipoPeriodo === 'mostra_completa' ? regras.desconto_mostra_completa : 0;
  const valorTotal = pontosSel.length * qtdRodadasEfetiva * regras.valor_padrao_ponto * (1 - desconto / 100);

  async function criarCampanha(e: React.FormEvent) {
    e.preventDefault();
    setErro('');
    setMsg('');
    try {
      await api('/api/anunciantes/campanhas', {
        method: 'POST',
        body: JSON.stringify({
          cidade_id: mapaDados.cidade_id,
          mostra_id: mapaDados.mostra.id,
          cliente_id: clienteSel ? Number(clienteSel) : null,
          titulo: tituloCamp,
          tipo_periodo: tipoPeriodo,
          rodadas_ids: rodadasSel,
          pontos_ids: pontosSel,
          anuncio_titulo: anuncioTitulo,
          criativo_url: criativoUrl,
          cta_url: ctaUrl,
        }),
      });
      setMsg('Campanha criada! Bolepix gerado e pontos reservados no mapa aguardando pagamento.');
      setPontosSel([]);
      setTituloCamp('');
      setAnuncioTitulo('');
      setAba('campanhas');
      await carregarTudo();
    } catch (err: any) {
      setErro(err.message);
    }
  }

  async function simularPagamento(id: number) {
    setErro('');
    await api(`/api/anunciantes/campanhas/${id}/simular-pagamento`, { method: 'POST' });
    setMsg('Pagamento Bolepix confirmado! Pontos garantidos e Nota Fiscal (NFS-e) emitida automaticamente.');
    await carregarTudo();
  }

  async function cancelarCampanha(id: number) {
    await api(`/api/anunciantes/campanhas/${id}/cancelar`, { method: 'POST' });
    setMsg('Campanha cancelada e pontos liberados automaticamente no mapa.');
    await carregarTudo();
  }

  async function criarCliente(e: React.FormEvent) {
    e.preventDefault();
    await api('/api/anunciantes/clientes', { method: 'POST', body: JSON.stringify(novoCliente) });
    setNovoCliente({ nome_marca: '', cnpj: '', segmento: '' });
    setMsg('Marca / Cliente adicionado à sua agência!');
    await carregarTudo();
  }

  if (checando) {
    return <div className="min-h-screen flex items-center justify-center text-sm text-slate-500">Carregando Portal...</div>;
  }

  if (!conta) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-[#F4F6F9] via-white to-[#E6EEF6] flex items-center justify-center p-6">
        <div className="max-w-4xl w-full bg-white rounded-3xl shadow-xl border border-slate-200 overflow-hidden grid md:grid-cols-2">
          <div className="p-10 bg-[#1E2C3E] text-white flex flex-col justify-between">
            <div>
              <img src="/logotipo-slogan-color.png" alt="Artdoor" className="h-14 bg-white rounded-2xl p-2.5 object-contain" />
              <div className="mt-8 inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white/10 text-[#F7C631] text-xs font-bold">
                PORTAL DO ANUNCIANTE & AGÊNCIAS
              </div>
              <h1 className="text-3xl font-black mt-3 leading-tight">
                Sua marca no verso das obras de arte da cidade.
              </h1>
              <p className="text-sm text-slate-300 mt-3 leading-relaxed">
                Escolha pontos exatos no mapa, visualize sua carta em 3D, pague com Bolepix + NFS-e automática e baixe
                relatórios de alcance em PDF.
              </p>
            </div>
            <div className="text-xs text-slate-400 pt-6 border-t border-white/10">
              Autoatendimento 100% web • KEN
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
                Já tenho cadastro
              </button>
              <button
                onClick={() => setModoAuth('cadastro')}
                className={`flex-1 py-2 rounded-lg cursor-pointer ${
                  modoAuth === 'cadastro' ? 'bg-[#1E2C3E] text-white' : 'text-slate-600'
                }`}
              >
                Cadastrar Empresa / Agência
              </button>
            </div>

            {modoAuth === 'login' ? (
              <form onSubmit={handleLogin} className="space-y-4">
                <div>
                  <label className="block text-xs font-bold uppercase text-slate-600 mb-1">E-mail</label>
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
                  Entrar no Portal do Anunciante
                </button>
                <p className="text-xs text-slate-400 text-center">
                  Conta demo Agência: <span className="font-mono text-slate-600">agencia@exemplo.com.br</span> /{' '}
                  <span className="font-mono text-slate-600">artdoor2026</span>
                </p>
              </form>
            ) : (
              <form onSubmit={handleCadastro} className="space-y-3">
                <div className="grid grid-cols-2 gap-2">
                  {(
                    [
                      ['anunciante_direto', 'Anunciante Direto'],
                      ['agencia', 'Agência de Publicidade'],
                    ] as const
                  ).map(([val, label]) => (
                    <button
                      type="button"
                      key={val}
                      onClick={() => setCadForm({ ...cadForm, tipo: val })}
                      className={`py-2 px-3 rounded-xl border text-xs font-bold cursor-pointer ${
                        cadForm.tipo === val
                          ? 'border-[#0088CC] bg-blue-50 text-[#0088CC]'
                          : 'border-slate-200 text-slate-600'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>
                <input
                  required
                  placeholder="Razão Social *"
                  value={cadForm.razao_social}
                  onChange={(e) => setCadForm({ ...cadForm, razao_social: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
                />
                <div className="grid grid-cols-2 gap-2">
                  <input
                    placeholder="Nome Fantasia"
                    value={cadForm.nome_fantasia}
                    onChange={(e) => setCadForm({ ...cadForm, nome_fantasia: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
                  />
                  <input
                    placeholder="CNPJ"
                    value={cadForm.cnpj}
                    onChange={(e) => setCadForm({ ...cadForm, cnpj: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
                  />
                </div>
                <input
                  required
                  type="email"
                  placeholder="E-mail corporativo *"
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
                  className="w-full py-2.5 rounded-xl bg-[#0088CC] hover:bg-[#0074AD] text-white font-bold text-sm cursor-pointer"
                >
                  Criar Conta Única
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
      {/* Header */}
      <header className="bg-[#1E2C3E] text-white sticky top-0 z-30 shadow-sm no-print">
        <div className="max-w-7xl mx-auto px-5 py-3.5 flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <img src="/logo-color.png" alt="Artdoor" className="h-9 bg-white rounded-lg p-1" />
            <div>
              <div className="font-extrabold text-base leading-none">Portal do Anunciante</div>
              <div className="text-[11px] text-slate-300 mt-0.5">
                {conta.nome_fantasia} • {conta.tipo === 'agencia' ? 'Agência de Publicidade' : 'Anunciante Direto'}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {(
              [
                ['comprar', 'Escolher Pontos', <MapPin className="w-4 h-4" />],
                ['campanhas', `Campanhas & Bolepix (${campanhas.length})`, <CreditCard className="w-4 h-4" />],
                ['relatorios', 'Relatórios (PDF)', <BarChart3 className="w-4 h-4" />],
                ...(conta.tipo === 'agencia' ? [['clientes', `Meus Clientes (${clientes.length})`, <Building2 className="w-4 h-4" />]] : []),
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
                setConta(null);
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

        {/* ================= ABA 1: MAPA + COMPRA DE PONTOS + PRÉVIA 3D ================= */}
        {aba === 'comprar' && mapaDados && (
          <div className="grid lg:grid-cols-12 gap-6">
            <div className="lg:col-span-8 space-y-4">
              <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h2 className="text-lg font-extrabold text-[#1E2C3E]">
                      1. Selecione Período e Pontos no Mapa ({mapaDados.mostra?.codigo})
                    </h2>
                    <p className="text-xs text-slate-500">
                      Mínimo: <strong>{regras.min_pontos_contratacao} pontos</strong> • Valor unitário:{' '}
                      <strong>R$ {regras.valor_padrao_ponto.toFixed(2)}/rodada</strong> • Desconto Mostra Completa:{' '}
                      <strong className="text-emerald-700">{regras.desconto_mostra_completa}% OFF</strong>
                    </p>
                  </div>

                  <div className="flex gap-2 text-xs font-bold">
                    <button
                      type="button"
                      onClick={() => setTipoPeriodo('rodadas')}
                      className={`px-3 py-1.5 rounded-lg border cursor-pointer ${
                        tipoPeriodo === 'rodadas' ? 'bg-[#1E2C3E] text-white border-[#1E2C3E]' : 'border-slate-300 text-slate-600'
                      }`}
                    >
                      Por Rodadas
                    </button>
                    <button
                      type="button"
                      onClick={() => setTipoPeriodo('mostra_completa')}
                      className={`px-3 py-1.5 rounded-lg border inline-flex items-center gap-1 cursor-pointer ${
                        tipoPeriodo === 'mostra_completa'
                          ? 'bg-emerald-600 text-white border-emerald-600'
                          : 'border-emerald-300 text-emerald-700 bg-emerald-50'
                      }`}
                    >
                      <Sparkles className="w-3.5 h-3.5" /> Mostra Completa (-{regras.desconto_mostra_completa}%)
                    </button>
                  </div>
                </div>

                {tipoPeriodo === 'rodadas' && (
                  <div className="flex flex-wrap gap-1.5">
                    {(mapaDados.rodadas || []).map((r: any) => {
                      const ativo = rodadasSel.includes(r.id);
                      return (
                        <button
                          key={r.id}
                          type="button"
                          onClick={() =>
                            setRodadasSel((prev) =>
                              prev.includes(r.id) ? prev.filter((id) => id !== r.id) : [...prev, r.id]
                            )
                          }
                          className={`px-2.5 py-1 rounded-lg text-xs font-mono font-bold border cursor-pointer ${
                            ativo
                              ? 'bg-[#0088CC] text-white border-[#0088CC]'
                              : 'bg-slate-50 text-slate-600 border-slate-200'
                          }`}
                        >
                          {r.codigo}
                        </button>
                      );
                    })}
                  </div>
                )}

                <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100 text-xs">
                  <div className="flex flex-wrap items-center gap-3">
                    <span className="inline-flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded-full bg-emerald-500" /> Disponível</span>
                    <span className="inline-flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded-full bg-[#0088CC]" /> Selecionado ({pontosSel.length})</span>
                    <span className="inline-flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded-full bg-amber-500" /> Reservado</span>
                    <span className="inline-flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded-full bg-red-500" /> Indisponível</span>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <select
                      value={categoriaFiltro}
                      onChange={(e) => setCategoriaFiltro(e.target.value)}
                      className="px-2.5 py-1.5 rounded-lg border border-slate-300 text-xs"
                    >
                      <option value="TODAS">Todas as categorias</option>
                      {(mapaDados.categorias || []).map((c: any) => (
                        <option key={c.categoria} value={c.categoria}>
                          {c.categoria} ({c.total})
                        </option>
                      ))}
                    </select>
                    <button
                      type="button"
                      onClick={() => selecionarLote(regras.min_pontos_contratacao)}
                      className="px-3 py-1.5 rounded-lg bg-[#0088CC] text-white font-bold cursor-pointer"
                    >
                      +{regras.min_pontos_contratacao} pontos livres
                    </button>
                    {pontosSel.length > 0 && (
                      <button
                        type="button"
                        onClick={() => setPontosSel([])}
                        className="px-2.5 py-1.5 rounded-lg border border-slate-300 text-slate-600 font-bold cursor-pointer"
                      >
                        Limpar
                      </button>
                    )}
                  </div>
                </div>

                <SelectPointsMap pontos={pontosFiltrados} selecionados={pontosSel} onTogglePonto={togglePonto} />
              </div>
            </div>

            {/* Coluna direita: Upload do Criativo + Prévia 3D + Resumo Bolepix */}
            <form onSubmit={criarCampanha} className="lg:col-span-4 bg-white rounded-2xl border border-slate-200 p-5 space-y-4 h-fit">
              <h2 className="text-base font-extrabold text-[#1E2C3E]">2. Criativo & Fechamento (Bolepix)</h2>

              <PreviewCard3D
                anuncioTitulo={anuncioTitulo}
                criativoUrl={criativoUrl}
                ctaUrl={ctaUrl}
                marca={
                  clientes.find((c) => String(c.id) === clienteSel)?.nome_marca || conta.nome_fantasia
                }
              />

              {conta.tipo === 'agencia' && (
                <div>
                  <label className="block text-xs font-bold text-slate-600 mb-1">Cliente / Marca</label>
                  <select
                    value={clienteSel}
                    onChange={(e) => setClienteSel(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
                  >
                    <option value="">Campanha própria da agência</option>
                    {clientes.map((c) => (
                      <option key={c.id} value={c.id}>{c.nome_marca}</option>
                    ))}
                  </select>
                </div>
              )}

              <input
                required
                placeholder="Nome interno da Campanha *"
                value={tituloCamp}
                onChange={(e) => setTituloCamp(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
              />

              <input
                required
                placeholder="Chamada exibida no verso da carta *"
                value={anuncioTitulo}
                onChange={(e) => setAnuncioTitulo(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
              />

              <input
                placeholder="Link de destino (CTA)"
                value={ctaUrl}
                onChange={(e) => setCtaUrl(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
              />

              <label className="flex items-center justify-center gap-2 border-2 border-dashed border-slate-300 rounded-xl py-3 px-4 text-xs font-bold text-[#0088CC] hover:border-[#0088CC] cursor-pointer">
                <Upload className="w-4 h-4" />
                <span>{criativoUrl ? 'Arte enviada ✓ (trocar)' : 'Fazer Upload da Arte do Anúncio'}</span>
                <input
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={async (e) => {
                    const f = e.target.files?.[0];
                    if (!f) return;
                    const res = await uploadCriativo(f);
                    setCriativoUrl(res.url);
                  }}
                />
              </label>

              <div className="rounded-xl bg-slate-50 border border-slate-200 p-3.5 space-y-1.5 text-xs">
                <div className="flex justify-between">
                  <span className="text-slate-500">Pontos selecionados:</span>
                  <strong className={pontosSel.length < regras.min_pontos_contratacao ? 'text-[#E04428]' : 'text-emerald-700'}>
                    {pontosSel.length} (mín. {regras.min_pontos_contratacao})
                  </strong>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">Período:</span>
                  <strong>{qtdRodadasEfetiva} rodada(s)</strong>
                </div>
                {desconto > 0 && (
                  <div className="flex justify-between text-emerald-700">
                    <span>Desconto Mostra Completa:</span>
                    <strong>-{desconto}%</strong>
                  </div>
                )}
                <div className="flex justify-between text-base font-black text-[#1E2C3E] pt-2 border-t border-slate-200">
                  <span>Total Bolepix:</span>
                  <span>R$ {valorTotal.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}</span>
                </div>
              </div>

              <button
                type="submit"
                className="w-full py-3 rounded-xl bg-[#E04428] hover:bg-[#C8381E] text-white font-extrabold text-sm shadow-sm cursor-pointer"
              >
                GERAR BOLEPIX E RESERVAR PONTOS
              </button>
            </form>
          </div>
        )}

        {/* ================= ABA 2: CAMPANHAS, BOLEPIX E NFS-E ================= */}
        {aba === 'campanhas' && (
          <div className="space-y-4">
            <h2 className="text-xl font-extrabold text-[#1E2C3E]">Minhas Campanhas, Bolepix & Notas Fiscais</h2>
            {campanhas.length === 0 ? (
              <div className="bg-white rounded-2xl border border-slate-200 p-10 text-center text-sm text-slate-500">
                Você ainda não criou nenhuma campanha. Selecione pontos na aba <strong>Escolher Pontos</strong>!
              </div>
            ) : (
              campanhas.map((c) => (
                <div key={c.id} className="bg-white rounded-2xl border border-slate-200 p-5 space-y-4">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <div className="flex items-center gap-2">
                        <h3 className="font-extrabold text-base text-[#1E2C3E]">{c.titulo}</h3>
                        {c.cliente_nome && (
                          <span className="px-2 py-0.5 rounded bg-blue-50 text-[#0088CC] text-xs font-bold">{c.cliente_nome}</span>
                        )}
                      </div>
                      <p className="text-xs text-slate-500 mt-0.5">
                        {c.cidade_nome} ({c.mostra_codigo}) • {c.qtd_pontos} pontos × {c.qtd_rodadas} rodada(s) • Total:{' '}
                        <strong>R$ {Number(c.valor_total).toLocaleString('pt-BR', { minimumFractionDigits: 2 })}</strong>
                      </p>
                    </div>

                    <div className="flex flex-wrap gap-2 text-xs font-bold">
                      <span
                        className={`px-2.5 py-1 rounded-full ${
                          c.status_criativo === 'aprovado'
                            ? 'bg-emerald-100 text-emerald-800'
                            : c.status_criativo === 'recusado'
                            ? 'bg-red-100 text-red-800'
                            : 'bg-amber-100 text-amber-800'
                        }`}
                      >
                        Criativo: {c.status_criativo}
                      </span>
                      <span
                        className={`px-2.5 py-1 rounded-full ${
                          c.status_pagamento === 'pago'
                            ? 'bg-emerald-100 text-emerald-800'
                            : c.status_pagamento === 'cancelado'
                            ? 'bg-slate-200 text-slate-600'
                            : 'bg-blue-100 text-[#0088CC]'
                        }`}
                      >
                        Pagamento: {c.status_pagamento}
                      </span>
                    </div>
                  </div>

                  {c.status_pagamento === 'aguardando_pagamento' && (
                    <div className="rounded-xl bg-slate-50 border border-slate-200 p-4 space-y-2 text-xs">
                      <div className="font-bold text-[#1E2C3E]">
                        Bolepix (Vencimento: {c.bolepix_vencimento}) — Pontos reservados temporariamente no mapa
                      </div>
                      <div className="font-mono bg-white border border-slate-200 rounded-lg px-3 py-2 flex items-center justify-between gap-2">
                        <span className="truncate">Linha digitável: {c.bolepix_codigo}</span>
                        <button
                          onClick={() => navigator.clipboard?.writeText(c.bolepix_codigo)}
                          className="text-[#0088CC] font-bold inline-flex items-center gap-1 shrink-0 cursor-pointer"
                        >
                          <Copy className="w-3.5 h-3.5" /> Copiar
                        </button>
                      </div>
                      <div className="flex flex-wrap gap-2 pt-2">
                        <button
                          onClick={() => simularPagamento(c.id)}
                          className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold cursor-pointer"
                        >
                          Simular Compensação Bolepix (Webhook + Emitir NFS-e)
                        </button>
                        <button
                          onClick={() => cancelarCampanha(c.id)}
                          className="px-4 py-2 rounded-xl border border-slate-300 text-slate-600 font-bold cursor-pointer"
                        >
                          Simular Vencimento / Cancelar (Liberar Pontos)
                        </button>
                      </div>
                    </div>
                  )}

                  {c.nfse_numero && (
                    <div className="rounded-xl bg-emerald-50 border border-emerald-200 p-3.5 flex flex-wrap items-center justify-between gap-2 text-xs">
                      <span className="inline-flex items-center gap-2 font-bold text-emerald-900">
                        <Receipt className="w-4 h-4" /> Nota Fiscal Emitida Automaticamente: <code>{c.nfse_numero}</code> ({c.nfse_emitida_em})
                      </span>
                      <button
                        onClick={() => window.print()}
                        className="px-3 py-1.5 rounded-lg bg-white border border-emerald-300 text-emerald-900 font-bold cursor-pointer"
                      >
                        Baixar NFS-e (PDF)
                      </button>
                    </div>
                  )}
                </div>
              ))
            )}
          </div>
        )}

        {/* ================= ABA 3: RELATÓRIOS LGPD + PDF ================= */}
        {aba === 'relatorios' && relatorio && (
          <div className="bg-white rounded-2xl border border-slate-200 p-6 space-y-6">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-4">
              <div>
                <h2 className="text-xl font-extrabold text-[#1E2C3E] flex items-center gap-2">
                  <FileText className="w-5 h-5 text-[#E04428]" />
                  Relatório de Alcance & Audiência — {conta.nome_fantasia}
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">{relatorio.lgpd_nota}</p>
              </div>
              <button
                onClick={() => window.print()}
                className="no-print inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#1E2C3E] hover:bg-[#0088CC] text-white text-xs font-bold cursor-pointer"
              >
                <Printer className="w-4 h-4" /> Baixar Relatório em PDF
              </button>
            </div>

            {relatorio.campanhas.length === 0 ? (
              <p className="text-sm text-slate-500 text-center py-8">Crie uma campanha para visualizar suas métricas.</p>
            ) : (
              <div className="space-y-4">
                {relatorio.campanhas.map((c: any) => (
                  <div key={c.id} className="rounded-2xl border border-slate-200 p-4">
                    <div className="flex justify-between items-center mb-3">
                      <div>
                        <div className="font-extrabold text-[#1E2C3E]">{c.titulo}</div>
                        <div className="text-xs text-slate-500">
                          {c.cliente_nome} • {c.cidade_nome} • {c.qtd_pontos} pontos ({c.qtd_rodadas} rodadas)
                        </div>
                      </div>
                      <span className="text-xs font-mono font-bold text-[#0088CC]">{c.nfse_numero || c.status_pagamento}</span>
                    </div>
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-center">
                      <div className="bg-slate-50 rounded-xl p-3">
                        <div className="text-xl font-black text-[#1E2C3E]">{c.metricas.coletas_nos_pontos}</div>
                        <div className="text-[11px] text-slate-500">Coletas nos Pontos</div>
                      </div>
                      <div className="bg-slate-50 rounded-xl p-3">
                        <div className="text-xl font-black text-[#E04428]">{c.metricas.giros_verso_anuncio}</div>
                        <div className="text-[11px] text-slate-500">Giros p/ o Anúncio</div>
                      </div>
                      <div className="bg-slate-50 rounded-xl p-3">
                        <div className="text-xl font-black text-[#0088CC]">{c.metricas.compartilhamentos}</div>
                        <div className="text-[11px] text-slate-500">Compartilhamentos</div>
                      </div>
                      <div className="bg-slate-50 rounded-xl p-3">
                        <div className="text-xl font-black text-emerald-600">{c.metricas.cliques_externos_link}</div>
                        <div className="text-[11px] text-slate-500">Cliques Externos</div>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}

            <div className="pt-4 border-t border-slate-100">
              <h3 className="text-sm font-bold text-[#1E2C3E] mb-2">Perfil Demográfico Agregado (LGPD)</h3>
              <div className="flex flex-wrap gap-2">
                {relatorio.perfil_audiencia_faixas.map((f: any) => (
                  <div key={f.faixa} className="px-3.5 py-2 rounded-xl bg-slate-50 border border-slate-200 text-xs">
                    Faixa <strong>{f.faixa}</strong>: {f.total} jogador(es)
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* ================= ABA 4: CLIENTES DA AGÊNCIA ================= */}
        {aba === 'clientes' && conta.tipo === 'agencia' && (
          <div className="grid md:grid-cols-2 gap-5">
            <div className="bg-white rounded-2xl border border-slate-200 p-5">
              <h3 className="font-extrabold text-sm text-[#1E2C3E] mb-3">Marcas / Clientes Gerenciados ({clientes.length})</h3>
              <div className="divide-y divide-slate-100">
                {clientes.map((cl) => (
                  <div key={cl.id} className="py-3 text-sm">
                    <div className="font-bold text-[#1E2C3E]">{cl.nome_marca}</div>
                    <div className="text-xs text-slate-500">{cl.segmento || 'Segmento geral'} • {cl.cnpj || 'Sem CNPJ'}</div>
                  </div>
                ))}
              </div>
            </div>

            <form onSubmit={criarCliente} className="bg-white rounded-2xl border border-slate-200 p-5 space-y-3 h-fit">
              <h3 className="font-extrabold text-sm text-[#1E2C3E] flex items-center gap-1.5">
                <Plus className="w-4 h-4 text-[#0088CC]" /> Novo Cliente / Marca
              </h3>
              <input
                required
                placeholder="Nome da Marca *"
                value={novoCliente.nome_marca}
                onChange={(e) => setNovoCliente({ ...novoCliente, nome_marca: e.target.value })}
                className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
              />
              <input
                placeholder="CNPJ"
                value={novoCliente.cnpj}
                onChange={(e) => setNovoCliente({ ...novoCliente, cnpj: e.target.value })}
                className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
              />
              <input
                placeholder="Segmento (ex.: Gastronomia, Educação)"
                value={novoCliente.segmento}
                onChange={(e) => setNovoCliente({ ...novoCliente, segmento: e.target.value })}
                className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
              />
              <button
                type="submit"
                className="w-full py-2.5 rounded-xl bg-[#0088CC] hover:bg-[#0074AD] text-white text-sm font-bold cursor-pointer"
              >
                Cadastrar Cliente
              </button>
            </form>
          </div>
        )}
      </main>
    </div>
  );
};

export default App;
