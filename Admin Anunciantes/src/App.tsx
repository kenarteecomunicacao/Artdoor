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
  Search,
  ShieldAlert,
  ShieldCheck,
  Calendar,
  Info,
  XCircle,
  FlaskConical,
  Link2,
} from 'lucide-react';
import { api, consultarCnpj, getToken, setToken, uploadCriativo } from './api';
import { SelectPointsMap, type PontoDisponivel } from './components/SelectPointsMap';
import { PreviewCard3D } from './components/PreviewCard3D';

type Aba = 'comprar' | 'campanhas' | 'relatorios' | 'clientes';

function mascararCnpj(v: string): string {
  const d = v.replace(/\D/g, '').slice(0, 14);
  if (d.length <= 2) return d;
  if (d.length <= 5) return `${d.slice(0, 2)}.${d.slice(2)}`;
  if (d.length <= 8) return `${d.slice(0, 2)}.${d.slice(2, 5)}.${d.slice(5)}`;
  if (d.length <= 12) return `${d.slice(0, 2)}.${d.slice(2, 5)}.${d.slice(5, 8)}/${d.slice(8)}`;
  return `${d.slice(0, 2)}.${d.slice(2, 5)}.${d.slice(5, 8)}/${d.slice(8, 12)}-${d.slice(12)}`;
}

function formatarDataBr(iso?: string): string {
  if (!iso) return '—';
  const parts = String(iso).slice(0, 10).split('-');
  if (parts.length !== 3) return iso;
  return `${parts[2]}/${parts[1]}/${parts[0]}`;
}

function formatarDataCurta(iso?: string): string {
  if (!iso) return '';
  const parts = String(iso).slice(0, 10).split('-');
  if (parts.length !== 3) return iso;
  return `${parts[2]}/${parts[1]}`;
}

function lerDimensoesImagem(file: File): Promise<{ width: number; height: number }> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      resolve({ width: img.naturalWidth, height: img.naturalHeight });
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error('Não foi possível ler as dimensões da imagem enviada.'));
    };
    img.src = url;
  });
}

function rotuloStatusPagamento(status: string): { label: string; cls: string } {
  switch (status) {
    case 'pago':
      return { label: 'Pago (NFS-e emitida)', cls: 'bg-emerald-100 text-emerald-800' };
    case 'cancelado':
      return { label: 'Cancelada pelo anunciante', cls: 'bg-slate-200 text-slate-700' };
    case 'vencido':
      return { label: 'Bolepix vencido (pontos liberados)', cls: 'bg-amber-100 text-amber-800' };
    default:
      return { label: 'Aguardando pagamento', cls: 'bg-blue-100 text-[#0088CC]' };
  }
}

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
    situacao_cadastral: '',
    cnae_principal: '',
    cnaes_secundarios: [] as Array<{ codigo: string; descricao: string }>,
    endereco_completo: '',
    cep: '',
    municipio: '',
    uf: '',
    telefone: '',
    email: '',
    senha: '',
    responsavel: '',
  });
  const [cnpjInfo, setCnpjInfo] = useState<any>(null);
  const [buscandoCnpj, setBuscandoCnpj] = useState(false);
  const [cnpjErro, setCnpjErro] = useState('');

  const [aba, setAba] = useState<Aba>('comprar');
  const [mapaDados, setMapaDados] = useState<any>(null);
  const [clientes, setClientes] = useState<any[]>([]);
  const [campanhas, setCampanhas] = useState<any[]>([]);
  const [relatorio, setRelatorio] = useState<any>(null);

  // Estado do construtor de campanha
  const [mostraSelId, setMostraSelId] = useState<number>(0);
  const [tipoPeriodo, setTipoPeriodo] = useState<'mostra_completa' | 'rodadas'>('rodadas');
  const [rodadasSel, setRodadasSel] = useState<number[]>([]);
  const [categoriaFiltro, setCategoriaFiltro] = useState('TODAS');
  const [pontosSel, setPontosSel] = useState<number[]>([]);
  const [clienteSel, setClienteSel] = useState('');
  const [tituloCamp, setTituloCamp] = useState('');
  const [anuncioTitulo, setAnuncioTitulo] = useState('');
  const [criativoUrl, setCriativoUrl] = useState('');
  const [criativoMeta, setCriativoMeta] = useState<{
    formato: string;
    width: number;
    height: number;
    mb: string;
    avisoProporcao?: string;
  } | null>(null);
  const [criativoErro, setCriativoErro] = useState('');
  const [ctaUrl, setCtaUrl] = useState('https://www.artdoor.com.br');

  // Novo cliente (Agência) com busca CNPJ
  const [novoCliente, setNovoCliente] = useState({
    nome_marca: '',
    razao_social: '',
    cnpj: '',
    situacao_cadastral: 'ATIVA',
    cnae_principal: '',
    endereco_completo: '',
    segmento: '',
  });
  const [clienteCnpjInfo, setClienteCnpjInfo] = useState<any>(null);
  const [buscandoClienteCnpj, setBuscandoClienteCnpj] = useState(false);
  const [clienteCnpjErro, setClienteCnpjErro] = useState('');

  // Confirmação inline de cancelamento real
  const [confirmandoCancelId, setConfirmandoCancelId] = useState<number | null>(null);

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
    const params = new URLSearchParams();
    if (mostraSelId > 0) params.set('mostra_id', String(mostraSelId));
    if (rodadasSel.length > 0) params.set('rodada_ids', rodadasSel.join(','));
    const qs = params.toString() ? `?${params.toString()}` : '';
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
    if (!mostraSelId && m.mostra?.id) {
      setMostraSelId(m.mostra.id);
    }
    if (rodadasSel.length === 0 && m.rodadas?.length > 0) {
      setRodadasSel([m.rodadas[0].id]);
    }
  }, [conta, mostraSelId, rodadasSel]);

  useEffect(() => {
    carregarTudo();
  }, [carregarTudo]);

  async function buscarCnpjCadastro(cnpjRaw?: string) {
    const alvo = (cnpjRaw ?? cadForm.cnpj).replace(/\D/g, '');
    if (alvo.length !== 14) {
      setCnpjErro('Informe os 14 dígitos do CNPJ para consultar.');
      return;
    }
    setBuscandoCnpj(true);
    setCnpjErro('');
    setAuthErro('');
    try {
      const dados = await consultarCnpj(alvo);
      setCnpjInfo(dados);
      setCadForm((prev) => ({
        ...prev,
        cnpj: dados.cnpj,
        razao_social: dados.razao_social || prev.razao_social,
        nome_fantasia: dados.nome_fantasia || dados.razao_social || prev.nome_fantasia,
        situacao_cadastral: dados.situacao_cadastral,
        cnae_principal: dados.cnae_principal?.codigo
          ? `${dados.cnae_principal.codigo} - ${dados.cnae_principal.descricao}`
          : '',
        cnaes_secundarios: dados.cnaes_secundarios || [],
        endereco_completo: dados.endereco?.completo || '',
        cep: dados.endereco?.cep || '',
        municipio: dados.endereco?.municipio || '',
        uf: dados.endereco?.uf || '',
        telefone: dados.telefone || prev.telefone,
        email: prev.email || dados.email || '',
        tipo: dados.sugere_agencia ? 'agencia' : prev.tipo,
      }));
    } catch (err: any) {
      setCnpjInfo(null);
      setCnpjErro(err.message);
    } finally {
      setBuscandoCnpj(false);
    }
  }

  async function buscarCnpjCliente(cnpjRaw?: string) {
    const alvo = (cnpjRaw ?? novoCliente.cnpj).replace(/\D/g, '');
    if (alvo.length !== 14) {
      setClienteCnpjErro('Informe os 14 dígitos do CNPJ do cliente.');
      return;
    }
    setBuscandoClienteCnpj(true);
    setClienteCnpjErro('');
    try {
      const dados = await consultarCnpj(alvo);
      setClienteCnpjInfo(dados);
      setNovoCliente((prev) => ({
        ...prev,
        cnpj: dados.cnpj,
        nome_marca: dados.nome_fantasia || dados.razao_social || prev.nome_marca,
        razao_social: dados.razao_social || '',
        situacao_cadastral: dados.situacao_cadastral,
        cnae_principal: dados.cnae_principal?.codigo
          ? `${dados.cnae_principal.codigo} - ${dados.cnae_principal.descricao}`
          : '',
        endereco_completo: dados.endereco?.completo || '',
        segmento: prev.segmento || dados.cnae_principal?.descricao || '',
      }));
    } catch (err: any) {
      setClienteCnpjInfo(null);
      setClienteCnpjErro(err.message);
    } finally {
      setBuscandoClienteCnpj(false);
    }
  }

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
    if (cnpjInfo && !cnpjInfo.ativa) {
      setAuthErro(`Cadastro bloqueado: CNPJ com situação "${cnpjInfo.situacao_cadastral}" na Receita Federal.`);
      return;
    }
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

  const pontosPorId = useMemo(() => {
    const m = new Map<number, PontoDisponivel>();
    for (const p of (mapaDados?.pontos || []) as PontoDisponivel[]) m.set(p.id, p);
    return m;
  }, [mapaDados]);

  const saldoBasePorCat = useMemo(() => {
    const m = new Map<string, number>();
    for (const c of mapaDados?.categorias || []) {
      m.set(c.categoria, Number(c.saldo_comercial ?? c.limite_comercial ?? c.total ?? 0));
    }
    return m;
  }, [mapaDados]);

  const selecionadosPorCat = useMemo(() => {
    const m = new Map<string, number>();
    for (const id of pontosSel) {
      const p = pontosPorId.get(id);
      if (!p) continue;
      m.set(p.categoria, (m.get(p.categoria) || 0) + 1);
    }
    return m;
  }, [pontosSel, pontosPorId]);

  const categoriasEsgotadas = useMemo(() => {
    const s = new Set<string>();
    for (const [cat, saldoBase] of saldoBasePorCat.entries()) {
      const selCat = selecionadosPorCat.get(cat) || 0;
      if (saldoBase - selCat <= 0) s.add(cat);
    }
    return s;
  }, [saldoBasePorCat, selecionadosPorCat]);

  const togglePonto = useCallback(
    (id: number) => {
      const ponto = pontosPorId.get(id);
      if (!ponto) return;
      setPontosSel((prev) => {
        if (prev.includes(id)) {
          setErro('');
          return prev.filter((x) => x !== id);
        }
        if (ponto.disponibilidade !== 'disponivel') {
          if (ponto.disponibilidade === 'cota_esgotada') {
            setErro('Não há mais pontos disponíveis nessa área.');
          }
          return prev;
        }
        const saldoBase = saldoBasePorCat.get(ponto.categoria) ?? 0;
        const jaSelNaCat = prev.reduce((acc, pid) => {
          const item = pontosPorId.get(pid);
          return acc + (item?.categoria === ponto.categoria ? 1 : 0);
        }, 0);
        if (jaSelNaCat >= saldoBase) {
          setErro('Não há mais pontos disponíveis nessa área.');
          return prev;
        }
        setErro('');
        return [...prev, id];
      });
    },
    [pontosPorId, saldoBasePorCat]
  );

  function selecionarLote(qtd: number) {
    const selSet = new Set(pontosSel);
    const saldoRestanteTemp = new Map<string, number>();
    for (const [cat, base] of saldoBasePorCat.entries()) {
      saldoRestanteTemp.set(cat, Math.max(0, base - (selecionadosPorCat.get(cat) || 0)));
    }

    const adicionados: number[] = [];
    for (const p of pontosFiltrados) {
      if (adicionados.length >= qtd) break;
      if (p.disponibilidade !== 'disponivel' || selSet.has(p.id)) continue;
      const rem = saldoRestanteTemp.get(p.categoria) ?? 0;
      if (rem <= 0) continue;
      adicionados.push(p.id);
      selSet.add(p.id);
      saldoRestanteTemp.set(p.categoria, rem - 1);
    }

    if (adicionados.length === 0) {
      setErro('Não há mais pontos disponíveis nessa área.');
      return;
    }
    setErro('');
    setPontosSel((prev) => [...prev, ...adicionados]);
  }

  function trocarMostra(novaMostra: any) {
    setMostraSelId(novaMostra.id);
    setPontosSel([]);
    if (novaMostra.rodadas?.length > 0) {
      setRodadasSel([novaMostra.rodadas[0].id]);
    } else {
      setRodadasSel([]);
    }
  }

  async function handleUploadCriativo(file: File) {
    setCriativoErro('');
    const tiposPermitidos = ['image/png', 'image/webp', 'image/jpeg', 'image/jpg'];
    if (!tiposPermitidos.includes(file.type.toLowerCase())) {
      setCriativoErro('Formato inválido. Envie apenas PNG, WEBP ou JPG.');
      return;
    }
    const maxBytes = 2 * 1024 * 1024;
    if (file.size > maxBytes) {
      setCriativoErro(`Arquivo muito grande (${(file.size / 1024 / 1024).toFixed(2)} MB). O limite máximo é 2 MB.`);
      return;
    }
    try {
      const { width, height } = await lerDimensoesImagem(file);
      if (width < 750 || height < 1000) {
        setCriativoErro(
          `Resolução abaixo do mínimo (${width} × ${height} px). O mínimo exigido é 750 × 1000 px (recomendado: 1080 × 1440 px).`
        );
        return;
      }
      const ratio = width / height;
      const avisoProporcao =
        Math.abs(ratio - 0.75) > 0.12
          ? `Proporção detectada (${width}×${height}) difere do padrão vertical 3:4 — poderá exibir margens extras nas bordas da carta.`
          : undefined;

      const res = await uploadCriativo(file);
      setCriativoUrl(res.url);
      setCriativoMeta({
        formato: file.type.replace('image/', '').toUpperCase(),
        width,
        height,
        mb: (file.size / 1024 / 1024).toFixed(2),
        avisoProporcao,
      });
    } catch (err: any) {
      setCriativoErro(err.message || 'Falha ao validar e enviar o criativo.');
    }
  }

  const regras = mapaDados?.regras_comerciais || {
    valor_padrao_ponto: 10,
    min_pontos_contratacao: 10,
    min_rodadas_contratacao: 1,
    desconto_mostra_completa: 20,
  };
  const mostraAtualObj = mapaDados?.mostra || null;
  const proximaMostraObj = mapaDados?.proxima_mostra || null;
  const mostrasDisponiveis: any[] = mapaDados?.mostras_disponiveis || (mostraAtualObj ? [mostraAtualObj] : []);
  const mostrarRodadasProximaAbaixo = Boolean(
    tipoPeriodo === 'rodadas' &&
      proximaMostraObj &&
      mostraAtualObj &&
      !mostraAtualObj.eh_proxima &&
      mapaDados?.em_ultima_rodada
  );

  const qtdRodadasEfetiva =
    tipoPeriodo === 'mostra_completa' ? mostraAtualObj?.rodadas?.length || 13 : rodadasSel.length;
  const desconto = tipoPeriodo === 'mostra_completa' ? regras.desconto_mostra_completa : 0;
  const valorTotal = pontosSel.length * qtdRodadasEfetiva * regras.valor_padrao_ponto * (1 - desconto / 100);
  const ctaValida = !ctaUrl.trim() || /^https:\/\/[^\s]+$/i.test(ctaUrl.trim());

  async function criarCampanha(e: React.FormEvent) {
    e.preventDefault();
    setErro('');
    setMsg('');
    if (!ctaValida) {
      setErro('O link de destino (CTA) deve começar com https:// (ex.: https://sualoja.com.br/?utm_source=artdoor).');
      return;
    }
    try {
      await api('/api/anunciantes/campanhas', {
        method: 'POST',
        body: JSON.stringify({
          cidade_id: mapaDados.cidade_id,
          mostra_id: mostraAtualObj.id,
          cliente_id: clienteSel ? Number(clienteSel) : null,
          titulo: tituloCamp,
          tipo_periodo: tipoPeriodo,
          rodadas_ids: rodadasSel,
          pontos_ids: pontosSel,
          anuncio_titulo: anuncioTitulo,
          criativo_url: criativoUrl,
          cta_url: ctaUrl.trim(),
        }),
      });
      setMsg('Campanha criada! Bolepix gerado e pontos reservados no mapa aguardando pagamento.');
      setPontosSel([]);
      setTituloCamp('');
      setAnuncioTitulo('');
      setCriativoUrl('');
      setCriativoMeta(null);
      setAba('campanhas');
      await carregarTudo();
    } catch (err: any) {
      setErro(err.message);
    }
  }

  async function simularPagamento(id: number) {
    setErro('');
    await api(`/api/anunciantes/campanhas/${id}/simular-pagamento`, { method: 'POST' });
    setMsg('Webhook simulado: pagamento Bolepix confirmado, pontos garantidos e NFS-e emitida automaticamente.');
    await carregarTudo();
  }

  async function simularVencimento(id: number) {
    setErro('');
    await api(`/api/anunciantes/campanhas/${id}/simular-vencimento`, { method: 'POST' });
    setMsg('Webhook simulado: Bolepix vencido sem compensação. Os pontos foram liberados automaticamente no mapa.');
    await carregarTudo();
  }

  async function cancelarCampanha(id: number) {
    setErro('');
    await api(`/api/anunciantes/campanhas/${id}/cancelar`, { method: 'POST' });
    setConfirmandoCancelId(null);
    setMsg('Campanha cancelada por sua solicitação. Os pontos reservados voltaram para disponíveis no mapa.');
    await carregarTudo();
  }

  async function criarCliente(e: React.FormEvent) {
    e.preventDefault();
    setErro('');
    if (clienteCnpjInfo && !clienteCnpjInfo.ativa) {
      setErro(`Cliente bloqueado: CNPJ com situação "${clienteCnpjInfo.situacao_cadastral}" na Receita Federal.`);
      return;
    }
    try {
      await api('/api/anunciantes/clientes', { method: 'POST', body: JSON.stringify(novoCliente) });
      setNovoCliente({
        nome_marca: '',
        razao_social: '',
        cnpj: '',
        situacao_cadastral: 'ATIVA',
        cnae_principal: '',
        endereco_completo: '',
        segmento: '',
      });
      setClienteCnpjInfo(null);
      setMsg('Marca / Cliente adicionado à sua agência!');
      await carregarTudo();
    } catch (err: any) {
      setErro(err.message);
    }
  }

  if (checando) {
    return <div className="min-h-screen flex items-center justify-center text-sm text-slate-500">Carregando Portal...</div>;
  }

  if (!conta) {
    const cadastroBloqueadoInativo = Boolean(cnpjInfo && !cnpjInfo.ativa);
    return (
      <div className="min-h-screen bg-gradient-to-br from-[#F4F6F9] via-white to-[#E6EEF6] flex items-center justify-center p-6">
        <div className="max-w-5xl w-full bg-white rounded-3xl shadow-xl border border-slate-200 overflow-hidden grid md:grid-cols-12">
          <div className="md:col-span-5 p-10 bg-[#1E2C3E] text-white flex flex-col justify-between">
            <div>
              <img src="/logotipo-slogan-color.png" alt="Artdoor" className="h-14 bg-white rounded-2xl p-2.5 object-contain" />
              <div className="mt-8 inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white/10 text-[#F7C631] text-xs font-bold">
                PORTAL DO ANUNCIANTE & AGÊNCIAS
              </div>
              <h1 className="text-3xl font-black mt-3 leading-tight">
                Sua marca no verso das obras de arte da cidade.
              </h1>
              <p className="text-sm text-slate-300 mt-3 leading-relaxed">
                Cadastro inteligente via CNPJ da Receita Federal, mapa unificado de pontos, prévia 3D, Bolepix + NFS-e
                automática e relatórios LGPD em PDF.
              </p>
            </div>
            <div className="text-xs text-slate-400 pt-6 border-t border-white/10">
              Autoatendimento 100% web • KEN
            </div>
          </div>

          <div className="md:col-span-7 p-8 sm:p-10">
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
                {/* Busca inteligente por CNPJ */}
                <div>
                  <label className="block text-xs font-bold uppercase text-slate-600 mb-1">
                    CNPJ (preenchimento automático via Receita Federal) *
                  </label>
                  <div className="flex gap-2">
                    <input
                      required
                      placeholder="00.000.000/0000-00"
                      value={cadForm.cnpj}
                      onChange={(e) => {
                        const fmt = mascararCnpj(e.target.value);
                        setCadForm({ ...cadForm, cnpj: fmt, situacao_cadastral: '' });
                        setCnpjInfo(null);
                        setCnpjErro('');
                        if (fmt.replace(/\D/g, '').length === 14) {
                          buscarCnpjCadastro(fmt);
                        }
                      }}
                      className="flex-1 px-3 py-2 rounded-xl border border-slate-300 text-sm font-mono"
                    />
                    <button
                      type="button"
                      disabled={buscandoCnpj}
                      onClick={() => buscarCnpjCadastro()}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#1E2C3E] hover:bg-[#0088CC] text-white text-xs font-bold cursor-pointer disabled:opacity-50"
                    >
                      <Search className="w-3.5 h-3.5" />
                      {buscandoCnpj ? 'Buscando...' : 'Buscar CNPJ'}
                    </button>
                  </div>
                </div>

                {cnpjErro && (
                  <div className="text-xs text-[#E04428] bg-red-50 border border-red-200 rounded-xl p-2.5 flex items-center gap-2">
                    <AlertCircle className="w-4 h-4 shrink-0" /> {cnpjErro}
                  </div>
                )}

                {cnpjInfo && (
                  <div
                    className={`rounded-xl border p-3 text-xs space-y-1.5 ${
                      cnpjInfo.ativa
                        ? 'bg-emerald-50 border-emerald-200 text-emerald-950'
                        : 'bg-red-50 border-red-300 text-red-900'
                    }`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2 font-bold">
                      <span className="inline-flex items-center gap-1.5">
                        {cnpjInfo.ativa ? (
                          <ShieldCheck className="w-4 h-4 text-emerald-600" />
                        ) : (
                          <ShieldAlert className="w-4 h-4 text-red-600" />
                        )}
                        Situação Cadastral: {cnpjInfo.situacao_cadastral}
                      </span>
                      <span className="text-[10px] opacity-75">Receita Federal ({cnpjInfo.fonte})</span>
                    </div>
                    {!cnpjInfo.ativa && (
                      <div className="font-bold text-red-700">
                        Cadastro bloqueado: apenas CNPJs com situação ATIVA podem anunciar no ArtDoor.
                      </div>
                    )}
                    {cnpjInfo.cnae_principal?.codigo && (
                      <div>
                        <strong>CNAE Principal:</strong> {cnpjInfo.cnae_principal.codigo} — {cnpjInfo.cnae_principal.descricao}
                      </div>
                    )}
                    {cnpjInfo.cnaes_secundarios?.length > 0 && (
                      <details className="text-[11px]">
                        <summary className="cursor-pointer font-semibold underline">
                          Ver {cnpjInfo.cnaes_secundarios.length} CNAE(s) secundário(s)
                        </summary>
                        <ul className="mt-1 space-y-0.5 pl-3 list-disc">
                          {cnpjInfo.cnaes_secundarios.slice(0, 6).map((c: any, idx: number) => (
                            <li key={idx}>
                              {c.codigo} — {c.descricao}
                            </li>
                          ))}
                        </ul>
                      </details>
                    )}
                    {cnpjInfo.endereco?.completo && (
                      <div>
                        <strong>Endereço:</strong> {cnpjInfo.endereco.completo}
                      </div>
                    )}
                    {cnpjInfo.sugere_agencia && cnpjInfo.ativa && (
                      <div className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-blue-100 text-[#0088CC] font-bold text-[11px]">
                        <Sparkles className="w-3 h-3" /> CNAE de publicidade detectado — marcado como Agência
                      </div>
                    )}
                  </div>
                )}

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
                    placeholder="Responsável"
                    value={cadForm.responsavel}
                    onChange={(e) => setCadForm({ ...cadForm, responsavel: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
                  />
                </div>
                <input
                  placeholder="Endereço fiscal (para NFS-e)"
                  value={cadForm.endereco_completo}
                  onChange={(e) => setCadForm({ ...cadForm, endereco_completo: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
                />
                <div className="grid grid-cols-2 gap-2">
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
                </div>

                {authErro && <div className="text-xs text-[#E04428] bg-red-50 border border-red-200 rounded-xl p-3">{authErro}</div>}
                <button
                  type="submit"
                  disabled={cadastroBloqueadoInativo}
                  className="w-full py-2.5 rounded-xl bg-[#0088CC] hover:bg-[#0074AD] disabled:bg-slate-300 disabled:cursor-not-allowed text-white font-bold text-sm cursor-pointer"
                >
                  {cadastroBloqueadoInativo ? 'Cadastro Bloqueado (CNPJ Inativo)' : 'Criar Conta Única'}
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
            <CheckCircle2 className="w-4 h-4 shrink-0" /> {msg}
          </div>
        )}
        {erro && (
          <div className="no-print flex items-center gap-2 text-xs font-semibold text-[#E04428] bg-red-50 border border-red-200 rounded-xl px-4 py-3">
            <AlertCircle className="w-4 h-4 shrink-0" /> {erro}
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
                      1. Selecione Período e Pontos no Mapa ({mostraAtualObj?.codigo})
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

                {/* Seletor de Mostra quando a Próxima Mostra já está disponível (ex.: na última rodada da Mostra atual) */}
                {mostrasDisponiveis.length > 1 && (
                  <div className="flex flex-wrap items-center gap-2 bg-slate-50 border border-slate-200 rounded-xl p-2.5">
                    <span className="text-[11px] font-bold uppercase text-slate-500 px-1 flex items-center gap-1">
                      <Calendar className="w-3.5 h-3.5 text-[#0088CC]" /> Mostra:
                    </span>
                    {mostrasDisponiveis.map((m) => {
                      const ativa = mostraAtualObj?.id === m.id;
                      return (
                        <button
                          key={m.id}
                          type="button"
                          onClick={() => trocarMostra(m)}
                          className={`px-3 py-1.5 rounded-lg text-xs font-bold border cursor-pointer transition ${
                            ativa
                              ? 'bg-[#1E2C3E] text-white border-[#1E2C3E]'
                              : 'bg-white text-slate-700 border-slate-300 hover:border-[#0088CC]'
                          }`}
                        >
                          {m.eh_proxima ? 'Próxima Mostra: ' : 'Mostra Atual: '}
                          {m.codigo} ({formatarDataBr(m.data_inicio)} a {formatarDataBr(m.data_fim)})
                        </button>
                      );
                    })}
                  </div>
                )}

                {/* Período total em destaque quando "Mostra Completa" está selecionada */}
                {tipoPeriodo === 'mostra_completa' && mostraAtualObj && (
                  <div className="rounded-xl bg-emerald-50 border border-emerald-200 p-3.5 flex flex-wrap items-center justify-between gap-2 text-xs text-emerald-950">
                    <div className="flex items-center gap-2">
                      <Calendar className="w-4 h-4 text-emerald-700 shrink-0" />
                      <div>
                        <div className="font-extrabold">
                          Período total da Mostra Completa ({mostraAtualObj.codigo}):{' '}
                          <span className="text-emerald-800">
                            {formatarDataBr(mostraAtualObj.data_inicio)} até {formatarDataBr(mostraAtualObj.data_fim)}
                          </span>
                        </div>
                        <div className="text-[11px] text-emerald-800">
                          {mostraAtualObj.total_rodadas || 13} rodadas semanais consecutivas (segunda a domingo) com{' '}
                          {regras.desconto_mostra_completa}% de desconto aplicado automaticamente.
                        </div>
                      </div>
                    </div>
                  </div>
                )}

                {/* Seleção individual de Rodadas + exibição automática das rodadas da Próxima Mostra quando na última rodada */}
                {tipoPeriodo === 'rodadas' && (
                  <div className="space-y-3">
                    <div>
                      <div className="text-[11px] font-bold text-slate-500 mb-1.5 flex items-center justify-between">
                        <span>
                          {mostraAtualObj?.eh_proxima ? 'Próxima Mostra' : 'Mostra Atual'} — {mostraAtualObj?.codigo} (
                          {formatarDataBr(mostraAtualObj?.data_inicio)} a {formatarDataBr(mostraAtualObj?.data_fim)})
                        </span>
                        {mapaDados.em_ultima_rodada && !mostraAtualObj?.eh_proxima && (
                          <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-amber-100 text-amber-800">
                            Última rodada ativa — Próxima Mostra liberada abaixo
                          </span>
                        )}
                      </div>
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
                              title={`${r.codigo}: ${formatarDataBr(r.data_inicio)} até ${formatarDataBr(r.data_fim)}`}
                              className={`px-2.5 py-1.5 rounded-lg text-[11px] font-mono font-bold border cursor-pointer flex flex-col items-start leading-tight ${
                                ativo
                                  ? 'bg-[#0088CC] text-white border-[#0088CC]'
                                  : 'bg-slate-50 text-slate-700 border-slate-200 hover:border-[#0088CC]'
                              }`}
                            >
                              <span>{r.codigo}</span>
                              <span className={`text-[9px] font-sans ${ativo ? 'text-blue-100' : 'text-slate-400'}`}>
                                {formatarDataCurta(r.data_inicio)}–{formatarDataCurta(r.data_fim)}
                              </span>
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    {mostrarRodadasProximaAbaixo && proximaMostraObj && (
                      <div className="pt-3 border-t border-dashed border-slate-200">
                        <div className="text-[11px] font-bold text-[#0088CC] mb-1.5 flex items-center gap-1.5">
                          <Sparkles className="w-3.5 h-3.5" />
                          Rodadas da Próxima Mostra — {proximaMostraObj.codigo} (
                          {formatarDataBr(proximaMostraObj.data_inicio)} a {formatarDataBr(proximaMostraObj.data_fim)})
                        </div>
                        <div className="flex flex-wrap gap-1.5">
                          {(proximaMostraObj.rodadas || []).map((r: any) => {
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
                                title={`${r.codigo}: ${formatarDataBr(r.data_inicio)} até ${formatarDataBr(r.data_fim)}`}
                                className={`px-2.5 py-1.5 rounded-lg text-[11px] font-mono font-bold border cursor-pointer flex flex-col items-start leading-tight ${
                                  ativo
                                    ? 'bg-[#0088CC] text-white border-[#0088CC]'
                                    : 'bg-blue-50/50 text-slate-700 border-blue-200 hover:border-[#0088CC]'
                                }`}
                              >
                                <span>{r.codigo}</span>
                                <span className={`text-[9px] font-sans ${ativo ? 'text-blue-100' : 'text-slate-500'}`}>
                                  {formatarDataCurta(r.data_inicio)}–{formatarDataCurta(r.data_fim)}
                                </span>
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    )}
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
                      onChange={(e) => {
                        setCategoriaFiltro(e.target.value);
                        setErro('');
                      }}
                      className="px-2.5 py-1.5 rounded-lg border border-slate-300 text-xs"
                    >
                      <option value="TODAS">Todas as categorias</option>
                      {(mapaDados.categorias || []).map((c: any) => {
                        const rem = Math.max(
                          0,
                          Number(c.saldo_comercial ?? c.limite_comercial ?? c.total) -
                            (selecionadosPorCat.get(c.categoria) || 0)
                        );
                        return (
                          <option key={c.categoria} value={c.categoria}>
                            {c.categoria} — {rem > 0 ? `${rem} disponíveis` : 'esgotada'}
                          </option>
                        );
                      })}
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
                        onClick={() => {
                          setPontosSel([]);
                          setErro('');
                        }}
                        className="px-2.5 py-1.5 rounded-lg border border-slate-300 text-slate-600 font-bold cursor-pointer"
                      >
                        Limpar
                      </button>
                    )}
                  </div>
                </div>

                {categoriaFiltro !== 'TODAS' &&
                  (() => {
                    const catAtual = (mapaDados.categorias || []).find((c: any) => c.categoria === categoriaFiltro);
                    if (!catAtual) return null;
                    const rem = Math.max(
                      0,
                      Number(catAtual.saldo_comercial ?? catAtual.limite_comercial ?? 0) -
                        (selecionadosPorCat.get(catAtual.categoria) || 0)
                    );
                    if (rem <= 0) {
                      return (
                        <div className="rounded-xl bg-amber-50 border border-amber-300 px-3.5 py-2.5 text-xs font-bold text-amber-900 flex items-center gap-2">
                          <AlertCircle className="w-4 h-4 text-amber-600 shrink-0" />
                          <span>Não há mais pontos disponíveis nessa área.</span>
                        </div>
                      );
                    }
                    return (
                      <div className="rounded-xl bg-slate-50 border border-slate-200 px-3.5 py-2 text-[11px] text-slate-700 flex flex-wrap items-center justify-between gap-2">
                        <span>
                          Você pode escolher <strong>quaisquer pontos livres</strong> desta categoria até o limite comercial (
                          {mapaDados.reserva_cultural?.percentual_max_comercial ?? 90}%).
                        </span>
                        <span className="font-bold text-[#1E2C3E]">
                          Restam {rem} de {catAtual.limite_comercial} pontos disponíveis nessa área
                        </span>
                      </div>
                    );
                  })()}

                <SelectPointsMap
                  pontos={pontosFiltrados}
                  selecionados={pontosSel}
                  categoriasEsgotadas={categoriasEsgotadas}
                  onTogglePonto={togglePonto}
                />
              </div>
            </div>

            {/* Coluna direita: Upload do Criativo + Especificações + Prévia 3D + Resumo Bolepix */}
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

              <div className="space-y-1">
                <label className="text-[11px] font-bold text-slate-600 flex items-center gap-1">
                  <Link2 className="w-3.5 h-3.5 text-[#0088CC]" /> Link de destino (CTA — obrigatório https://)
                </label>
                <input
                  required
                  type="url"
                  placeholder="https://sualoja.com.br/?utm_source=artdoor"
                  value={ctaUrl}
                  onChange={(e) => setCtaUrl(e.target.value)}
                  className={`w-full px-3 py-2 rounded-xl border text-sm ${
                    ctaValida ? 'border-slate-300' : 'border-red-400 bg-red-50'
                  }`}
                />
                <p className="text-[10px] text-slate-400">
                  Aceita parâmetros UTM (ex.: <code>?utm_source=artdoor&amp;utm_medium=carta</code>) para rastreio no seu Analytics.
                </p>
              </div>

              {/* Guia técnico detalhado de especificações do criativo */}
              <div className="rounded-xl bg-blue-50/70 border border-blue-200 p-3 text-[11px] text-slate-700 space-y-1">
                <div className="font-extrabold text-[#1E2C3E] flex items-center gap-1.5">
                  <Info className="w-3.5 h-3.5 text-[#0088CC]" /> Especificações técnicas do criativo
                </div>
                <ul className="space-y-0.5 pl-4 list-disc text-slate-600">
                  <li><strong>Formatos aceitos:</strong> PNG, WEBP ou JPG (modo RGB)</li>
                  <li><strong>Resolução vertical (3:4):</strong> recomendado <strong>1080 × 1440 px</strong> (mín. 750 × 1000 px)</li>
                  <li><strong>Peso máximo:</strong> até <strong>2 MB</strong></li>
                  <li><strong>Margem de segurança:</strong> manter textos/logos a 60 px das bordas</li>
                </ul>
              </div>

              <label className="flex items-center justify-center gap-2 border-2 border-dashed border-slate-300 rounded-xl py-3 px-4 text-xs font-bold text-[#0088CC] hover:border-[#0088CC] cursor-pointer">
                <Upload className="w-4 h-4" />
                <span>{criativoUrl ? 'Arte validada ✓ (clique para trocar)' : 'Enviar Arte (PNG, WEBP ou JPG • máx. 2 MB)'}</span>
                <input
                  type="file"
                  accept="image/png,image/webp,image/jpeg"
                  className="hidden"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) handleUploadCriativo(f);
                    e.target.value = '';
                  }}
                />
              </label>

              {criativoErro && (
                <div className="text-xs text-[#E04428] bg-red-50 border border-red-200 rounded-xl p-2.5 flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0" /> {criativoErro}
                </div>
              )}

              {criativoMeta && (
                <div className="rounded-xl bg-emerald-50 border border-emerald-200 p-2.5 text-[11px] text-emerald-900 space-y-1">
                  <div className="font-bold flex items-center gap-1.5">
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                    Arte validada: {criativoMeta.formato} • {criativoMeta.width} × {criativoMeta.height} px • {criativoMeta.mb} MB
                  </div>
                  {criativoMeta.avisoProporcao && (
                    <div className="text-amber-800 bg-amber-50 border border-amber-200 rounded-lg px-2 py-1">
                      {criativoMeta.avisoProporcao}
                    </div>
                  )}
                </div>
              )}

              <div className="rounded-xl bg-slate-50 border border-slate-200 p-3.5 space-y-1.5 text-xs">
                <div className="flex justify-between">
                  <span className="text-slate-500">Pontos selecionados:</span>
                  <strong className={pontosSel.length < regras.min_pontos_contratacao ? 'text-[#E04428]' : 'text-emerald-700'}>
                    {pontosSel.length} (mín. {regras.min_pontos_contratacao})
                  </strong>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">Período:</span>
                  <strong>
                    {tipoPeriodo === 'mostra_completa' && mostraAtualObj
                      ? `${qtdRodadasEfetiva} rodadas (${formatarDataBr(mostraAtualObj.data_inicio)} a ${formatarDataBr(mostraAtualObj.data_fim)})`
                      : `${qtdRodadasEfetiva} rodada(s)`}
                  </strong>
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
              campanhas.map((c) => {
                const stPag = rotuloStatusPagamento(c.status_pagamento);
                return (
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
                          {c.cidade_nome} ({c.mostra_codigo}
                          {c.tipo_periodo === 'mostra_completa' && c.mostra_data_inicio
                            ? ` • ${formatarDataBr(c.mostra_data_inicio)} a ${formatarDataBr(c.mostra_data_fim)}`
                            : ''}
                          ) • {c.qtd_pontos} pontos × {c.qtd_rodadas} rodada(s) • Total:{' '}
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
                        <span className={`px-2.5 py-1 rounded-full ${stPag.cls}`}>
                          {stPag.label}
                        </span>
                      </div>
                    </div>

                    {c.status_pagamento === 'aguardando_pagamento' && (
                      <div className="space-y-3">
                        <div className="rounded-xl bg-slate-50 border border-slate-200 p-4 space-y-3 text-xs">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="font-bold text-[#1E2C3E]">
                              Bolepix (Vencimento: {formatarDataBr(c.bolepix_vencimento)}) — Pontos reservados temporariamente no mapa
                            </div>
                            {/* Ação real do anunciante: Cancelamento com confirmação */}
                            {confirmandoCancelId === c.id ? (
                              <div className="flex items-center gap-2 bg-red-50 border border-red-200 rounded-lg px-2.5 py-1.5">
                                <span className="text-red-800 font-bold">Liberar pontos e cancelar?</span>
                                <button
                                  type="button"
                                  onClick={() => cancelarCampanha(c.id)}
                                  className="px-2.5 py-1 rounded bg-[#E04428] text-white font-bold cursor-pointer"
                                >
                                  Sim, cancelar
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setConfirmandoCancelId(null)}
                                  className="px-2 py-1 rounded bg-white border border-slate-300 text-slate-600 font-bold cursor-pointer"
                                >
                                  Voltar
                                </button>
                              </div>
                            ) : (
                              <button
                                type="button"
                                onClick={() => setConfirmandoCancelId(c.id)}
                                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-red-200 text-[#E04428] hover:bg-red-50 font-bold cursor-pointer"
                              >
                                <XCircle className="w-3.5 h-3.5" /> Cancelar campanha
                              </button>
                            )}
                          </div>

                          <div className="font-mono bg-white border border-slate-200 rounded-lg px-3 py-2 flex items-center justify-between gap-2">
                            <span className="truncate">Linha digitável: {c.bolepix_codigo}</span>
                            <button
                              type="button"
                              onClick={() => navigator.clipboard?.writeText(c.bolepix_codigo)}
                              className="text-[#0088CC] font-bold inline-flex items-center gap-1 shrink-0 cursor-pointer"
                            >
                              <Copy className="w-3.5 h-3.5" /> Copiar
                            </button>
                          </div>
                        </div>

                        {/* Faixa separada de ambiente de teste (webhooks bancários Asaas) */}
                        <div className="rounded-xl bg-amber-50/70 border border-dashed border-amber-300 p-3 text-xs space-y-2">
                          <div className="font-bold text-amber-900 flex items-center gap-1.5 text-[11px] uppercase">
                            <FlaskConical className="w-3.5 h-3.5" /> Ambiente de Teste — Simulação de Webhook Bancário (Asaas Sandbox • oculto em produção)
                          </div>
                          <div className="flex flex-wrap gap-2">
                            <button
                              type="button"
                              onClick={() => simularPagamento(c.id)}
                              className="px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold cursor-pointer"
                            >
                              Simular Pagamento (Bolepix + Emitir NFS-e)
                            </button>
                            <button
                              type="button"
                              onClick={() => simularVencimento(c.id)}
                              className="px-3.5 py-2 rounded-xl bg-amber-600 hover:bg-amber-700 text-white font-bold cursor-pointer"
                            >
                              Simular Vencimento do Bolepix (Webhook)
                            </button>
                          </div>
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
                );
              })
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

        {/* ================= ABA 4: CLIENTES DA AGÊNCIA (COM BUSCA CNPJ) ================= */}
        {aba === 'clientes' && conta.tipo === 'agencia' && (
          <div className="grid md:grid-cols-2 gap-5">
            <div className="bg-white rounded-2xl border border-slate-200 p-5">
              <h3 className="font-extrabold text-sm text-[#1E2C3E] mb-3">Marcas / Clientes Gerenciados ({clientes.length})</h3>
              <div className="divide-y divide-slate-100">
                {clientes.map((cl) => (
                  <div key={cl.id} className="py-3 text-sm">
                    <div className="font-bold text-[#1E2C3E] flex items-center gap-2">
                      <span>{cl.nome_marca}</span>
                      {cl.situacao_cadastral && (
                        <span className="text-[10px] px-1.5 py-0.5 rounded bg-emerald-100 text-emerald-800 font-bold">
                          {cl.situacao_cadastral}
                        </span>
                      )}
                    </div>
                    <div className="text-xs text-slate-500">{cl.segmento || 'Segmento geral'} • {cl.cnpj || 'Sem CNPJ'}</div>
                    {cl.endereco_completo && (
                      <div className="text-[11px] text-slate-400 mt-0.5">{cl.endereco_completo}</div>
                    )}
                  </div>
                ))}
              </div>
            </div>

            <form onSubmit={criarCliente} className="bg-white rounded-2xl border border-slate-200 p-5 space-y-3 h-fit">
              <h3 className="font-extrabold text-sm text-[#1E2C3E] flex items-center gap-1.5">
                <Plus className="w-4 h-4 text-[#0088CC]" /> Novo Cliente / Marca (com busca por CNPJ)
              </h3>
              <div className="flex gap-2">
                <input
                  placeholder="CNPJ do cliente (00.000.000/0000-00)"
                  value={novoCliente.cnpj}
                  onChange={(e) => {
                    const fmt = mascararCnpj(e.target.value);
                    setNovoCliente({ ...novoCliente, cnpj: fmt });
                    setClienteCnpjInfo(null);
                    setClienteCnpjErro('');
                    if (fmt.replace(/\D/g, '').length === 14) {
                      buscarCnpjCliente(fmt);
                    }
                  }}
                  className="flex-1 px-3 py-2 rounded-xl border border-slate-300 text-sm font-mono"
                />
                <button
                  type="button"
                  disabled={buscandoClienteCnpj}
                  onClick={() => buscarCnpjCliente()}
                  className="inline-flex items-center gap-1 px-3 py-2 rounded-xl bg-[#1E2C3E] text-white text-xs font-bold cursor-pointer disabled:opacity-50"
                >
                  <Search className="w-3.5 h-3.5" /> {buscandoClienteCnpj ? '...' : 'Buscar'}
                </button>
              </div>
              {clienteCnpjErro && (
                <div className="text-xs text-[#E04428] bg-red-50 border border-red-200 rounded-xl p-2">{clienteCnpjErro}</div>
              )}
              {clienteCnpjInfo && (
                <div
                  className={`rounded-xl border p-2.5 text-xs space-y-1 ${
                    clienteCnpjInfo.ativa
                      ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                      : 'bg-red-50 border-red-300 text-red-900'
                  }`}
                >
                  <div className="font-bold">
                    Situação: {clienteCnpjInfo.situacao_cadastral} {!clienteCnpjInfo.ativa && '— Cadastro bloqueado!'}
                  </div>
                  {clienteCnpjInfo.cnae_principal?.codigo && (
                    <div>CNAE: {clienteCnpjInfo.cnae_principal.codigo} — {clienteCnpjInfo.cnae_principal.descricao}</div>
                  )}
                  {clienteCnpjInfo.endereco?.completo && <div>Endereço: {clienteCnpjInfo.endereco.completo}</div>}
                </div>
              )}
              <input
                required
                placeholder="Nome da Marca / Fantasia *"
                value={novoCliente.nome_marca}
                onChange={(e) => setNovoCliente({ ...novoCliente, nome_marca: e.target.value })}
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
                disabled={Boolean(clienteCnpjInfo && !clienteCnpjInfo.ativa)}
                className="w-full py-2.5 rounded-xl bg-[#0088CC] hover:bg-[#0074AD] disabled:bg-slate-300 disabled:cursor-not-allowed text-white text-sm font-bold cursor-pointer"
              >
                {clienteCnpjInfo && !clienteCnpjInfo.ativa ? 'Cliente Bloqueado (CNPJ Inativo)' : 'Cadastrar Cliente'}
              </button>
            </form>
          </div>
        )}
      </main>
    </div>
  );
};

export default App;
