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
  ShieldAlert,
  Search,
  Sparkles,
  Shuffle,
  BookOpen,
  X,
  Info,
  Eye,
} from 'lucide-react';
import { api, consultarCnpj, getToken, setToken, uploadArte } from './api';
import { SelectPointsMap, type PontoDisponivel } from './components/SelectPointsMap';
import { PreviewCard3D } from './components/PreviewCard3D';

type Aba = 'premios_pontos' | 'vouchers' | 'relatorios';

function mascararCnpj(v: string): string {
  const d = v.replace(/\D/g, '').slice(0, 14);
  if (d.length <= 2) return d;
  if (d.length <= 5) return `${d.slice(0, 2)}.${d.slice(2)}`;
  if (d.length <= 8) return `${d.slice(0, 2)}.${d.slice(2, 5)}.${d.slice(5)}`;
  if (d.length <= 12) return `${d.slice(0, 2)}.${d.slice(2, 5)}.${d.slice(5, 8)}/${d.slice(8)}`;
  return `${d.slice(0, 2)}.${d.slice(2, 5)}.${d.slice(5, 8)}/${d.slice(8, 12)}-${d.slice(12)}`;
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
      reject(new Error('Não foi possível ler as dimensões da imagem. Verifique se o arquivo é válido.'));
    };
    img.src = url;
  });
}

export const App: React.FC = () => {
  const [parceiro, setParceiro] = useState<any>(null);
  const [checando, setChecando] = useState(true);
  const [modoAuth, setModoAuth] = useState<'login' | 'cadastro'>('login');
  const [authErro, setAuthErro] = useState('');
  const [loginForm, setLoginForm] = useState({ email: 'parcerias@tca.ba.gov.br', senha: 'artdoor2026' });
  const [cadForm, setCadForm] = useState({
    cnpj: '',
    razao_social: '',
    nome: '',
    situacao_cadastral: '',
    cnae_principal: '',
    cnaes_secundarios: [] as Array<{ codigo: string; descricao: string }>,
    endereco_completo: '',
    tipo_nome: 'Teatro',
    email: '',
    senha: '',
    telefone: '',
    aceite_regulamento: true,
  });
  const [cnpjInfo, setCnpjInfo] = useState<any>(null);
  const [buscandoCnpj, setBuscandoCnpj] = useState(false);
  const [cnpjErro, setCnpjErro] = useState('');

  // Primeira aba padrão: Prêmios & Pontos (unificada)
  const [aba, setAba] = useState<Aba>('premios_pontos');
  const [mostrarRegulamento, setMostrarRegulamento] = useState(false);

  const [resumo, setResumo] = useState<any>(null);
  const [vouchers, setVouchers] = useState<any[]>([]);
  const [codigoInput, setCodigoInput] = useState('');
  const [voucherResult, setVoucherResult] = useState<any>(null);

  // Formulário unificado de Prêmio Cultural + Sorteio Aleatório de Pontos (Caminho A — Clube de Pontos)
  const [rodadaSel, setRodadaSel] = useState<number>(0);
  const [novoPremio, setNovoPremio] = useState({
    nome: '',
    descricao: '',
    custo_pontos: 300,
    estoque_total: 3,
    anuncio_titulo: '',
    criativo_url: '',
    cta_url: 'https://www.artdoor.com.br',
  });

  // Mapa aberto automaticamente ao cadastrar 1 prêmio cultural (ou ao inspecionar um prêmio existente)
  const [mapaAberto, setMapaAberto] = useState(false);
  const [pontosMapa, setPontosMapa] = useState<PontoDisponivel[]>([]);
  const [pontosSorteadosIds, setPontosSorteadosIds] = useState<number[]>([]);
  const [ultimoSorteioInfo, setUltimoSorteioInfo] = useState<{
    premioNome: string;
    rodadaCodigo: string;
    qtdPontos: number;
    pontosDetalhes: Array<{ id: number; descricao: string; categoria: string; bairro?: string }>;
  } | null>(null);

  const [msg, setMsg] = useState('');
  const [erro, setErro] = useState('');
  const [criativoErro, setCriativoErro] = useState('');
  const [criativoMeta, setCriativoMeta] = useState<{
    formato: string;
    width: number;
    height: number;
    mb: string;
    avisoProporcao?: string;
  } | null>(null);

  async function handleUploadArteParceiro(file: File) {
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

      const res = await uploadArte(file);
      setNovoPremio((prev) => ({ ...prev, criativo_url: res.url }));
      setCriativoMeta({
        formato: file.type.replace('image/', '').toUpperCase(),
        width,
        height,
        mb: (file.size / 1024 / 1024).toFixed(2),
        avisoProporcao,
      });
    } catch (err: any) {
      setCriativoErro(err.message || 'Falha ao validar e enviar a arte.');
    }
  }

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
      setAba('premios_pontos');
    } catch (err: any) {
      setAuthErro(err.message);
    }
  }

  async function buscarCnpjParceiro(cnpjRaw?: string) {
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
        nome: dados.nome_fantasia || dados.razao_social || prev.nome,
        situacao_cadastral: dados.situacao_cadastral,
        cnae_principal: dados.cnae_principal?.codigo
          ? `${dados.cnae_principal.codigo} - ${dados.cnae_principal.descricao}`
          : '',
        cnaes_secundarios: dados.cnaes_secundarios || [],
        endereco_completo: dados.endereco?.completo || '',
        telefone: dados.telefone || prev.telefone,
        email: prev.email || dados.email || '',
        tipo_nome: dados.sugere_tipo_parceiro || prev.tipo_nome,
      }));
    } catch (err: any) {
      setCnpjInfo(null);
      setCnpjErro(err.message);
    } finally {
      setBuscandoCnpj(false);
    }
  }

  async function handleCadastro(e: React.FormEvent) {
    e.preventDefault();
    setAuthErro('');
    if (cnpjInfo && !cnpjInfo.ativa) {
      setAuthErro(`Cadastro bloqueado: CNPJ com situação "${cnpjInfo.situacao_cadastral}" na Receita Federal.`);
      return;
    }
    if (!cadForm.aceite_regulamento) {
      setAuthErro('É obrigatório aceitar o Regulamento de Parceria Cultural da KEN.');
      return;
    }
    try {
      const res = await api('/api/parceiros-portal/cadastro', { method: 'POST', body: JSON.stringify(cadForm) });
      setToken(res.token);
      setParceiro(res.parceiro);
      setAba('premios_pontos');
    } catch (err: any) {
      setAuthErro(err.message);
    }
  }

  async function cadastrarPremioESortear(e: React.FormEvent) {
    e.preventDefault();
    setErro('');
    setMsg('');
    if (!resumo?.mostra?.id || !rodadaSel) {
      setErro('Selecione uma rodada válida.');
      return;
    }
    try {
      const res = await api('/api/parceiros-portal/premios-com-sorteio', {
        method: 'POST',
        body: JSON.stringify({
          mostra_id: resumo.mostra.id,
          rodada_id: rodadaSel,
          nome: novoPremio.nome,
          descricao: novoPremio.descricao,
          custo_pontos: novoPremio.custo_pontos,
          estoque_total: novoPremio.estoque_total,
          anuncio_titulo: novoPremio.anuncio_titulo || `${resumo?.parceiro?.nome || parceiro.nome} — ${novoPremio.nome}`,
          criativo_url: novoPremio.criativo_url,
          cta_url: novoPremio.cta_url,
        }),
      });

      const rodadaObj = (resumo.rodadas || []).find((r: any) => r.id === rodadaSel);
      setPontosSorteadosIds(res.pontos_sorteados_ids || []);
      setUltimoSorteioInfo({
        premioNome: novoPremio.nome,
        rodadaCodigo: rodadaObj?.codigo || 'Rodada atual',
        qtdPontos: res.qtd_sorteada,
        pontosDetalhes: res.pontos_sorteados || [],
      });
      setMapaAberto(true);
      setNovoPremio({
        nome: '',
        descricao: '',
        custo_pontos: 300,
        estoque_total: 3,
        anuncio_titulo: '',
        criativo_url: '',
        cta_url: 'https://www.artdoor.com.br',
      });
      setMsg(
        `Prêmio cadastrado! ${res.qtd_sorteada} ponto(s) foram sorteados aleatoriamente na cidade, exibidos no mapa abaixo e enviados para aprovação na KEN.`
      );
      await carregarDados();
    } catch (err: any) {
      setErro(err.message);
    }
  }

  async function visualizarCampanhaNoMapa(camp: any) {
    setRodadaSel(Number(camp.rodada_id));
    const m = await api(`/api/parceiros-portal/mapa-disponibilidade?rodada_id=${camp.rodada_id}`);
    setPontosMapa(m.pontos || []);
    const ids: number[] = camp.pontos_ids || [];
    setPontosSorteadosIds(ids);
    const detalhes = (m.pontos || []).filter((p: any) => ids.includes(p.id));
    setUltimoSorteioInfo({
      premioNome: camp.premio_nome || camp.anuncio_titulo,
      rodadaCodigo: camp.rodada_codigo || '',
      qtdPontos: ids.length,
      pontosDetalhes: detalhes,
    });
    setMapaAberto(true);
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

  const cotaRaw = resumo?.cota || {};
  const cota = {
    pontos_por_premio: Number(cotaRaw.pontos_por_premio ?? 10) || 10,
    percentual_max_parceiros: Number(cotaRaw.percentual_max_parceiros ?? 10) || 10,
    total_pontos_cidade: Number(cotaRaw.total_pontos_cidade ?? 2240) || 0,
    limite_global_rodada: Number(cotaRaw.limite_global_rodada ?? 224) || 0,
    ocupados_global_por_rodada: cotaRaw.ocupados_global_por_rodada || {},
    pontos_alocados: Number(cotaRaw.pontos_alocados ?? 0) || 0,
  };
  const ocupadosNaRodadaSel = Number(cota.ocupados_global_por_rodada?.[rodadaSel] || 0);
  const saldoGlobalRodada = Math.max(0, cota.limite_global_rodada - ocupadosNaRodadaSel);
  const pctOcupadoRodada =
    cota.limite_global_rodada > 0 ? Math.min(100, Math.round((ocupadosNaRodadaSel / cota.limite_global_rodada) * 100)) : 0;

  if (checando) {
    return <div className="min-h-screen flex items-center justify-center text-sm text-slate-500">Carregando Portal...</div>;
  }

  const modalRegulamento = mostrarRegulamento && (
    <div className="fixed inset-0 z-50 bg-slate-900/60 flex items-center justify-center p-4">
      <div className="bg-white rounded-3xl max-w-2xl w-full max-h-[85vh] flex flex-col shadow-2xl overflow-hidden">
        <div className="px-6 py-4 bg-[#1E2C3E] text-white flex items-center justify-between">
          <div className="flex items-center gap-2 font-extrabold text-sm">
            <BookOpen className="w-4 h-4 text-[#F7C631]" /> Regulamento de Parceria Cultural — ARTDOOR (KEN)
          </div>
          <button
            type="button"
            onClick={() => setMostrarRegulamento(false)}
            className="p-1.5 rounded-lg bg-white/10 hover:bg-white/20 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
        <div className="p-6 overflow-y-auto text-xs text-slate-700 space-y-3 leading-relaxed">
          <p className="text-[11px] bg-amber-50 border border-amber-200 rounded-xl p-3 text-amber-950">
            <strong>Minuta Operacional v1.0 (KEN):</strong> Regras de permuta cultural entre espaços/marcas parceiras e a
            plataforma ARTDOOR.
          </p>
          <div>
            <h4 className="font-extrabold text-[#1E2C3E] text-sm">1. Objeto da Parceria (Permuta Cultural)</h4>
            <p>
              O Parceiro oferece produtos/experiências culturais (ex.: par de ingressos, vouchers para livros de literatura,
              assinaturas mensais de plataformas como Spotify ou Prime Video) aos jogadores do ARTDOOR, recebendo em
              contrapartida espaço de divulgação no verso das cartas digitais georreferenciadas.
            </p>
          </div>
          <div>
            <h4 className="font-extrabold text-[#1E2C3E] text-sm">2. CNPJ Ativo</h4>
            <p>
              Apenas pessoas jurídicas com CNPJ em situação cadastral <strong>ATIVA</strong> na Receita Federal podem
              participar como parceiras do ARTDOOR.
            </p>
          </div>
          <div>
            <h4 className="font-extrabold text-[#1E2C3E] text-sm">3. Cota por Prêmio, Limite de 10% e Sorteio Aleatório</h4>
            <ul className="list-disc pl-5 space-y-1">
              <li>
                Cada produto cultural cadastrado concede a quantidade de pontos vigente definida pela KEN no Admin ArtDoor
                (padrão atual: <strong>{cota.pontos_por_premio} pontos por prêmio</strong>).
              </li>
              <li>
                O somatório de pontos destinados a todos os parceiros culturais em uma mesma rodada é limitado a{' '}
                <strong>{cota.percentual_max_parceiros}% do total de pontos da cidade</strong> (preservando ao menos 90%
                para anunciantes comerciais).
              </li>
              <li>
                <strong>Distribuição aleatória:</strong> os pontos de contrapartida são sorteados automaticamente pelo
                sistema entre os pontos livres da cidade (sem escolha manual de endereços) e exibidos no mapa do portal.
              </li>
            </ul>
          </div>
          <div>
            <h4 className="font-extrabold text-[#1E2C3E] text-sm">4. Criativos e Moderação</h4>
            <p>
              Os anúncios devem seguir o padrão vertical 3:4 (PNG/WEBP/JPG, recomendado 1080 × 1440 px, até 2 MB, link
              https://) e passam por aprovação da KEN antes da exibição pública.
            </p>
          </div>
          <div>
            <h4 className="font-extrabold text-[#1E2C3E] text-sm">5. Honra aos Prêmios e Validação de Vouchers</h4>
            <p>
              O Parceiro compromete-se a entregar integralmente o prêmio ofertado, sem cobrança adicional ao ganhador,
              realizando a conferência e baixa do código único (ex.: <code>ART-XXXXXX</code>) na aba{' '}
              <strong>Validar Vouchers</strong> no ato da retirada para prevenir uso duplicado.
            </p>
          </div>
          <div>
            <h4 className="font-extrabold text-[#1E2C3E] text-sm">6. Privacidade e LGPD</h4>
            <p>
              Todos os relatórios de alcance e audiência são 100% agregados e anonimizados conforme a LGPD (Lei nº
              13.709/2018), sem exposição de CPF ou dados sensíveis dos jogadores.
            </p>
          </div>
        </div>
        <div className="px-6 py-3.5 bg-slate-50 border-t border-slate-200 flex justify-end">
          <button
            type="button"
            onClick={() => setMostrarRegulamento(false)}
            className="px-5 py-2 rounded-xl bg-[#1E2C3E] text-white text-xs font-bold cursor-pointer"
          >
            Entendi
          </button>
        </div>
      </div>
    </div>
  );

  if (!parceiro) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-[#F4F6F9] via-white to-[#FFF7ED] flex items-center justify-center p-6">
        {modalRegulamento}
        <div className="max-w-4xl w-full bg-white rounded-3xl shadow-xl border border-slate-200 overflow-hidden grid md:grid-cols-2">
          <div className="p-10 bg-[#1E2C3E] text-white flex flex-col justify-between">
            <div>
              <img src="/logotipo-slogan-color.png" alt="Artdoor" className="h-14 bg-white rounded-2xl p-2.5 object-contain" />
              <div className="mt-8 inline-flex items-center gap-2 px-3 py-1 rounded-full bg-amber-400/20 text-[#F7C631] text-xs font-bold">
                PORTAL DO PARCEIRO CULTURAL
              </div>
              <h1 className="text-3xl font-black mt-3 leading-tight">
                Teatros, cinemas, livrarias e marcas culturais conectados à cidade.
              </h1>
              <p className="text-sm text-slate-300 mt-3 leading-relaxed">
                Cadastre prêmios culturais (ingressos, livros, assinaturas de streaming), receba automaticamente pontos
                sorteados na cidade e valide vouchers direto na bilheteria.
              </p>
            </div>
            <div className="text-xs text-slate-400 pt-6 border-t border-white/10 flex items-center justify-between">
              <span>Permuta cultural inteligente • KEN</span>
              <button
                type="button"
                onClick={() => setMostrarRegulamento(true)}
                className="text-[#F7C631] hover:underline font-bold cursor-pointer"
              >
                Ler Regulamento
              </button>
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
                          buscarCnpjParceiro(fmt);
                        }
                      }}
                      className="flex-1 px-3 py-2 rounded-xl border border-slate-300 text-sm font-mono"
                    />
                    <button
                      type="button"
                      disabled={buscandoCnpj}
                      onClick={() => buscarCnpjParceiro()}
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
                        Cadastro bloqueado: apenas instituições com CNPJ ATIVO podem ser parceiras do ArtDoor.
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
                    {cnpjInfo.sugere_tipo_parceiro && cnpjInfo.ativa && (
                      <div className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-amber-100 text-amber-900 font-bold text-[11px]">
                        <Sparkles className="w-3 h-3" /> Categoria sugerida pelo CNAE: {cnpjInfo.sugere_tipo_parceiro}
                      </div>
                    )}
                  </div>
                )}

                <input
                  required
                  placeholder="Nome do espaço / parceiro (Fantasia) *"
                  value={cadForm.nome}
                  onChange={(e) => setCadForm({ ...cadForm, nome: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
                />
                <input
                  placeholder="Razão Social"
                  value={cadForm.razao_social}
                  onChange={(e) => setCadForm({ ...cadForm, razao_social: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
                />
                <input
                  placeholder="Endereço completo"
                  value={cadForm.endereco_completo}
                  onChange={(e) => setCadForm({ ...cadForm, endereco_completo: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
                />
                <select
                  value={cadForm.tipo_nome}
                  onChange={(e) => setCadForm({ ...cadForm, tipo_nome: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
                >
                  {['Teatro', 'Cinema', 'Circo', 'Casa de Show', 'Livraria', 'Sebo', 'Museu / Centro Cultural', 'Streaming / Cultura Digital'].map((t) => (
                    <option key={t} value={t}>{t}</option>
                  ))}
                </select>
                <div className="grid grid-cols-2 gap-2">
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
                </div>
                <label className="flex items-start gap-2 text-[11px] text-slate-600 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={cadForm.aceite_regulamento}
                    onChange={(e) => setCadForm({ ...cadForm, aceite_regulamento: e.target.checked })}
                    className="mt-0.5"
                  />
                  <span>
                    Li e aceito o{' '}
                    <button
                      type="button"
                      onClick={() => setMostrarRegulamento(true)}
                      className="text-[#0088CC] font-bold underline cursor-pointer"
                    >
                      Regulamento de Parceria Cultural da KEN
                    </button>{' '}
                    (permuta com pontos sorteados aleatoriamente e teto de 10% da cidade).
                  </span>
                </label>
                {authErro && <div className="text-xs text-[#E04428] bg-red-50 border border-red-200 rounded-xl p-3">{authErro}</div>}
                <button
                  type="submit"
                  disabled={Boolean(cnpjInfo && !cnpjInfo.ativa)}
                  className="w-full py-2.5 rounded-xl bg-[#0088CC] hover:bg-[#0074AD] disabled:bg-slate-300 disabled:cursor-not-allowed text-white font-bold text-sm cursor-pointer"
                >
                  {cnpjInfo && !cnpjInfo.ativa ? 'Cadastro Bloqueado (CNPJ Inativo)' : 'Cadastrar Parceiro Cultural'}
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
      {modalRegulamento}

      <header className="bg-[#1E2C3E] text-white sticky top-0 z-30 shadow-sm no-print">
        <div className="max-w-7xl mx-auto px-5 py-3.5 flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <img src="/logo-color.png" alt="Artdoor" className="h-9 bg-white rounded-lg p-1" />
            <div>
              <div className="font-extrabold text-base leading-none">{resumo?.parceiro?.nome || parceiro.nome}</div>
              <div className="text-[11px] text-slate-300 mt-0.5">
                Portal do Parceiro Cultural • <strong>{cota.pontos_por_premio} pontos</strong> por prêmio • Teto{' '}
                <strong>{cota.percentual_max_parceiros}%</strong> da cidade
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {(
              [
                ['premios_pontos', `Prêmios & Pontos (${resumo?.premios?.length ?? 0})`, <Gift className="w-4 h-4" />],
                ['vouchers', `Validar Vouchers (${vouchers.length})`, <Ticket className="w-4 h-4" />],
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
              type="button"
              onClick={() => setMostrarRegulamento(true)}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white/10 hover:bg-white/20 text-xs font-bold text-[#F7C631] cursor-pointer"
              title="Ler Regulamento de Parceria Cultural"
            >
              <BookOpen className="w-4 h-4" /> Regulamento
            </button>

            <button
              onClick={() => {
                setToken(null);
                setParceiro(null);
              }}
              className="p-2 rounded-xl bg-white/10 hover:bg-white/20 cursor-pointer"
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

        {/* ================= ABA 1 (PRIMEIRA): PRÊMIOS CULTURAIS & PONTOS SORTEADOS ================= */}
        {aba === 'premios_pontos' && resumo && (
          <div className="space-y-6">
            {/* Faixa de transparência: Regra vigente + Teto de 10% da cidade */}
            <div className="grid md:grid-cols-3 gap-4">
              <div className="bg-[#1E2C3E] text-white rounded-2xl p-4">
                <div className="text-[11px] font-bold uppercase text-[#F7C631]">Contrapartida por Prêmio</div>
                <div className="text-2xl font-black mt-1">{cota.pontos_por_premio} pontos / prêmio</div>
                <div className="text-[11px] text-slate-300 mt-0.5">
                  Regra definida pela KEN (Admin ArtDoor)
                </div>
              </div>

              <div className="bg-white rounded-2xl border border-slate-200 p-4">
                <div className="text-[11px] font-bold uppercase text-slate-500">
                  Teto de Permuta na Cidade ({cota.percentual_max_parceiros}%)
                </div>
                <div className="text-xl font-black text-[#1E2C3E] mt-1">
                  {ocupadosNaRodadaSel} / {cota.limite_global_rodada} pontos na rodada
                </div>
                <div className="w-full h-2 bg-slate-100 rounded-full overflow-hidden mt-2">
                  <div
                    className={`h-full ${pctOcupadoRodada >= 90 ? 'bg-[#E04428]' : 'bg-[#0088CC]'}`}
                    style={{ width: `${pctOcupadoRodada}%` }}
                  />
                </div>
                <div className="text-[11px] text-slate-500 mt-1">
                  {saldoGlobalRodada} pontos livres para permuta nesta rodada ({cota.total_pontos_cidade} pts totais em{' '}
                  {resumo.parceiro?.cidade_nome || 'Salvador'})
                </div>
              </div>

              <div className="bg-amber-50 rounded-2xl border border-amber-200 p-4 flex flex-col justify-center">
                <div className="text-xs font-extrabold text-amber-950 flex items-center gap-1.5">
                  <Shuffle className="w-4 h-4 text-[#E04428]" /> Distribuição Aleatória de Pontos
                </div>
                <p className="text-[11px] text-amber-900 mt-1 leading-relaxed">
                  Ao adicionar <strong>1 prêmio cultural</strong>, o mapa se abre automaticamente exibindo os{' '}
                  <strong>{cota.pontos_por_premio} pontos escolhidos aleatoriamente</strong> pelo sistema entre os pontos
                  livres da cidade.
                </p>
              </div>
            </div>

            {/* Formulário unificado: Adicionar 1 Prêmio Cultural (+ Criativo) + Prévia 3D */}
            <div className="grid lg:grid-cols-12 gap-6">
              <form
                onSubmit={cadastrarPremioESortear}
                className="lg:col-span-7 bg-white rounded-2xl border border-slate-200 p-5 space-y-4 h-fit"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h2 className="text-base font-extrabold text-[#1E2C3E] flex items-center gap-2">
                    <Plus className="w-4 h-4 text-[#E04428]" /> Adicionar 1 Prêmio Cultural & Sortear Pontos
                  </h2>
                  <span className="text-[11px] font-bold px-2.5 py-1 rounded-full bg-blue-50 text-[#0088CC]">
                    +{cota.pontos_por_premio} pontos sorteados automaticamente
                  </span>
                </div>

                <div className="grid sm:grid-cols-3 gap-3">
                  <div>
                    <label className="block text-xs font-bold text-slate-600 mb-1">Rodada da Mostra *</label>
                    <select
                      required
                      value={rodadaSel}
                      onChange={(e) => setRodadaSel(Number(e.target.value))}
                      className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
                    >
                      {(resumo.rodadas || []).map((r: any) => (
                        <option key={r.id} value={r.id}>
                          {r.codigo} ({formatarDataCurta(r.data_inicio)}–{formatarDataCurta(r.data_fim)})
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-slate-600 mb-1">Custo no Drop (pontos)</label>
                    <input
                      type="number"
                      min={10}
                      max={10000}
                      step={10}
                      value={novoPremio.custo_pontos}
                      onChange={(e) => setNovoPremio({ ...novoPremio, custo_pontos: Math.max(10, Number(e.target.value)) })}
                      className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm font-mono font-bold"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-slate-600 mb-1">Estoque (unid. / pares)</label>
                    <input
                      type="number"
                      min={1}
                      max={500}
                      value={novoPremio.estoque_total}
                      onChange={(e) => setNovoPremio({ ...novoPremio, estoque_total: Math.max(1, Number(e.target.value)) })}
                      className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm font-mono font-bold"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-600 mb-1">Produto Cultural Ofertado *</label>
                  <input
                    required
                    placeholder="Ex.: Par de ingressos, Voucher livro de literatura, Assinatura mensal Spotify / Prime Video..."
                    value={novoPremio.nome}
                    onChange={(e) => setNovoPremio({ ...novoPremio, nome: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
                  />
                </div>

                <textarea
                  rows={2}
                  placeholder="Descrição / instruções de retirada ou ativação do voucher pelo ganhador"
                  value={novoPremio.descricao}
                  onChange={(e) => setNovoPremio({ ...novoPremio, descricao: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
                />

                <div className="pt-2 border-t border-slate-100 space-y-3">
                  <div className="text-xs font-extrabold text-[#1E2C3E]">Anúncio no Verso da Carta (Contrapartida)</div>
                  <div className="grid sm:grid-cols-2 gap-3">
                    <input
                      required
                      placeholder="Chamada exibida no verso da carta *"
                      value={novoPremio.anuncio_titulo}
                      onChange={(e) => setNovoPremio({ ...novoPremio, anuncio_titulo: e.target.value })}
                      className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
                    />
                    <input
                      required
                      type="url"
                      placeholder="Link de destino (https://...)"
                      value={novoPremio.cta_url}
                      onChange={(e) => setNovoPremio({ ...novoPremio, cta_url: e.target.value })}
                      className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
                    />
                  </div>

                  {/* Guia técnico detalhado de especificações do criativo (idêntico ao Admin Anunciantes) */}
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
                    <span>
                      {novoPremio.criativo_url
                        ? 'Arte validada ✓ (clique para trocar)'
                        : 'Enviar Arte do Parceiro (PNG, WEBP ou JPG • máx. 2 MB)'}
                    </span>
                    <input
                      type="file"
                      accept="image/png,image/webp,image/jpeg"
                      className="hidden"
                      onChange={(e) => {
                        const f = e.target.files?.[0];
                        if (f) handleUploadArteParceiro(f);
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
                        Arte aprovada na validação técnica: {criativoMeta.formato} • {criativoMeta.width} × {criativoMeta.height} px • {criativoMeta.mb} MB
                      </div>
                      {criativoMeta.avisoProporcao && (
                        <div className="text-amber-800 font-semibold">{criativoMeta.avisoProporcao}</div>
                      )}
                    </div>
                  )}
                </div>

                <button
                  type="submit"
                  disabled={saldoGlobalRodada <= 0}
                  className="w-full py-3 rounded-xl bg-[#E04428] hover:bg-[#C8381E] disabled:bg-slate-300 disabled:cursor-not-allowed text-white font-extrabold text-sm cursor-pointer flex items-center justify-center gap-2"
                >
                  <Shuffle className="w-4 h-4" />
                  {saldoGlobalRodada <= 0
                    ? `Limite de ${cota.percentual_max_parceiros}% atingido nesta rodada`
                    : `CADASTRAR PRÊMIO E SORTEAR ${Math.min(cota.pontos_por_premio, saldoGlobalRodada)} PONTOS NO MAPA`}
                </button>
              </form>

              {/* Coluna direita: Prévia 3D + Prêmios já cadastrados */}
              <div className="lg:col-span-5 space-y-4">
                <div className="bg-white rounded-2xl border border-slate-200 p-5">
                  <div className="text-xs font-extrabold text-[#1E2C3E] mb-3">Prévia 3D da Carta Dupla Face</div>
                  <PreviewCard3D
                    anuncioTitulo={novoPremio.anuncio_titulo || novoPremio.nome || 'Seu anúncio cultural'}
                    criativoUrl={novoPremio.criativo_url}
                    ctaUrl={novoPremio.cta_url}
                    marca={resumo.parceiro?.nome || parceiro.nome}
                    selo="APOIO CULTURAL"
                  />
                </div>

                <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-3">
                  <h3 className="font-extrabold text-sm text-[#1E2C3E]">
                    Meus Prêmios & Campanhas de Permuta ({resumo.campanhas.length})
                  </h3>
                  {resumo.campanhas.length === 0 ? (
                    <p className="text-xs text-slate-400">
                      Cadastre seu primeiro prêmio cultural ao lado para sortear os pontos e abrir o mapa.
                    </p>
                  ) : (
                    <div className="divide-y divide-slate-100 max-h-64 overflow-y-auto">
                      {resumo.campanhas.map((c: any) => (
                        <div key={c.id} className="py-2.5 flex items-center justify-between gap-2 text-xs">
                          <div>
                            <div className="font-bold text-[#1E2C3E]">{c.premio_nome || c.anuncio_titulo}</div>
                            <div className="text-slate-500">
                              {c.rodada_codigo} • <strong>{c.pontos_ids.length} pontos sorteados</strong> •{' '}
                              <span
                                className={
                                  c.status_criativo === 'aprovado'
                                    ? 'text-emerald-700 font-bold'
                                    : 'text-amber-700 font-bold'
                                }
                              >
                                {c.status_criativo}
                              </span>
                            </div>
                          </div>
                          <button
                            type="button"
                            onClick={() => visualizarCampanhaNoMapa(c)}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 hover:border-[#0088CC] text-[#0088CC] font-bold cursor-pointer shrink-0"
                          >
                            <Eye className="w-3.5 h-3.5" /> Ver mapa
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            </div>

            {/* MAPA DE PONTOS SORTEADOS — Abre automaticamente ao adicionar 1 prêmio cultural (ou ao clicar em "Ver mapa") */}
            {mapaAberto && ultimoSorteioInfo && (
              <div className="bg-white rounded-2xl border-2 border-[#0088CC] p-5 space-y-4 shadow-md">
                <div className="flex flex-wrap items-start justify-between gap-4">
                  <div className="space-y-1">
                    <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-red-50 text-[#E04428] text-[11px] font-extrabold">
                      <MapPin className="w-3.5 h-3.5" /> MAPA DA PERMUTA CULTURAL — {ultimoSorteioInfo.rodadaCodigo}
                    </div>
                    <h3 className="text-lg font-black text-[#1E2C3E]">
                      Pontos atribuídos para: {ultimoSorteioInfo.premioNome}
                    </h3>
                    <p className="text-xs text-slate-600 flex items-center gap-1.5">
                      <Shuffle className="w-3.5 h-3.5 text-[#0088CC] shrink-0" />
                      <span>
                        <strong>Os pontos são escolhidos aleatoriamente</strong> pelo sistema entre os pontos livres da
                        cidade (limitados a {cota.percentual_max_parceiros}% do inventário municipal para permutas).
                      </span>
                    </p>
                  </div>

                  {/* Caixa de destaque com a quantidade de pontos sorteados */}
                  <div className="flex items-center gap-3">
                    <div className="rounded-2xl bg-[#1E2C3E] text-white px-5 py-3 text-center">
                      <div className="text-[10px] uppercase font-bold text-[#F7C631]">Pontos Sorteados</div>
                      <div className="text-3xl font-black leading-none mt-1">{ultimoSorteioInfo.qtdPontos}</div>
                      <div className="text-[10px] text-slate-300 mt-1">escolha aleatória</div>
                    </div>
                    <button
                      type="button"
                      onClick={() => setMapaAberto(false)}
                      className="p-2 rounded-xl border border-slate-200 text-slate-500 hover:bg-slate-100 cursor-pointer"
                      title="Recolher mapa"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-4 text-xs">
                  <span className="inline-flex items-center gap-1.5 font-bold text-[#E04428]">
                    <span className="w-3 h-3 rounded-full bg-[#E04428] border border-[#1E2C3E]" /> Seus {ultimoSorteioInfo.qtdPontos} pontos sorteados
                  </span>
                  <span className="inline-flex items-center gap-1.5 text-slate-500">
                    <span className="w-2.5 h-2.5 rounded-full bg-emerald-500/60" /> Demais pontos livres da cidade
                  </span>
                  <span className="inline-flex items-center gap-1.5 text-slate-500">
                    <span className="w-2.5 h-2.5 rounded-full bg-slate-400" /> Ocupados nesta rodada
                  </span>
                </div>

                <SelectPointsMap pontos={pontosMapa} selecionados={pontosSorteadosIds} somenteLeitura />

                {ultimoSorteioInfo.pontosDetalhes.length > 0 && (
                  <div className="pt-2 border-t border-slate-100">
                    <div className="text-xs font-bold text-[#1E2C3E] mb-2">
                      Lista dos {ultimoSorteioInfo.pontosDetalhes.length} pontos sorteados aleatoriamente:
                    </div>
                    <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-2">
                      {ultimoSorteioInfo.pontosDetalhes.map((pt) => (
                        <div key={pt.id} className="text-[11px] bg-slate-50 border border-slate-200 rounded-xl px-3 py-2">
                          <div className="font-bold text-[#1E2C3E] truncate">{pt.descricao}</div>
                          <div className="text-slate-500 truncate">{pt.categoria}</div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        )}

        {/* ================= ABA 2: VALIDADOR / BAIXA DE VOUCHERS (BILHETERIA) ================= */}
        {aba === 'vouchers' && (
          <div className="grid lg:grid-cols-12 gap-6">
            <div className="lg:col-span-5 bg-white rounded-2xl border border-slate-200 p-6 space-y-4 h-fit">
              <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-amber-50 text-amber-900 text-xs font-extrabold">
                <Ticket className="w-4 h-4 text-[#E04428]" /> BILHETERIA / BALCÃO
              </div>
              <h2 className="text-xl font-black text-[#1E2C3E]">Validar & Dar Baixa em Voucher</h2>
              <p className="text-xs text-slate-500">
                Quando um ganhador chegar com o código gerado no App Artdoor, digite-o abaixo para confirmar a
                autenticidade, entregar o prêmio cultural e bloquear uso duplicado.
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

        {/* ================= ABA 3: RELATÓRIO EM PDF ================= */}
        {aba === 'relatorios' && resumo && (
          <div className="bg-white rounded-2xl border border-slate-200 p-6 space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-4">
              <div>
                <h2 className="text-xl font-extrabold text-[#1E2C3E]">
                  Relatório de Parceria Cultural — {resumo.parceiro?.nome}
                </h2>
                <p className="text-xs text-slate-500">
                  Vigência: {resumo.parceiro?.data_assinatura || '—'} até {resumo.parceiro?.data_renovacao || '—'} • Dados
                  100% agregados conforme a LGPD.
                </p>
              </div>
              <button
                onClick={() => window.print()}
                className="no-print inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#1E2C3E] hover:bg-[#0088CC] text-white text-xs font-bold cursor-pointer"
              >
                <Printer className="w-4 h-4" /> Baixar Relatório em PDF
              </button>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 text-center">
              <div className="bg-slate-50 rounded-2xl p-4">
                <div className="text-2xl font-black text-[#1E2C3E]">{resumo.premios.length}</div>
                <div className="text-xs text-slate-500">Prêmios Ofertados</div>
              </div>
              <div className="bg-slate-50 rounded-2xl p-4">
                <div className="text-2xl font-black text-[#0088CC]">{cota.pontos_alocados}</div>
                <div className="text-xs text-slate-500">Pontos Divulgados</div>
              </div>
              <div className="bg-slate-50 rounded-2xl p-4">
                <div className="text-2xl font-black text-[#E04428]">{vouchers.length}</div>
                <div className="text-xs text-slate-500">Vouchers Resgatados</div>
              </div>
              <div className="bg-slate-50 rounded-2xl p-4">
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
