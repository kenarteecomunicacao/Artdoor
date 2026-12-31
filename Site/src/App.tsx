import React, { useEffect, useMemo, useState } from 'react';
import {
  MapPin,
  Palette,
  Trophy,
  Gift,
  FileText,
  Smartphone,
  Sparkles,
  Megaphone,
  Handshake,
  ShieldCheck,
  X,
  Compass,
  Share2,
} from 'lucide-react';
import { Card3DWeb } from './components/Card3DWeb';
import { PublicMap, type PontoPublico } from './components/PublicMap';
import { RegulamentoSection } from './components/RegulamentoSection';
import { PoliticaPrivacidadeSection, TermosUsoSection } from './components/LegalDocumentsSection';
import { SharedCardPage } from './pages/SharedCardPage';
import { SharedPrizePhotoPage } from './pages/SharedPrizePhotoPage';
import { apiUrl, PORTAL_URLS } from './api';

type Secao = 'inicio' | 'mapa' | 'artistas' | 'premios' | 'regulamento' | 'privacidade' | 'termos';

export const App: React.FC = () => {
  const [rotaLink, setRotaLink] = useState<string | null>(() => {
    const m = window.location.pathname.match(/^\/o\/([^/]+)/);
    return m ? decodeURIComponent(m[1]) : null;
  });
  const [rotaFotoPremio, setRotaFotoPremio] = useState<string | null>(() => {
    const m = window.location.pathname.match(/^\/p\/([^/]+)/);
    return m ? decodeURIComponent(m[1]) : null;
  });

  const [secao, setSecao] = useState<Secao>(() => {
    const p = window.location.pathname.toLowerCase();
    if (p === '/privacidade' || p === '/politica-de-privacidade') return 'privacidade';
    if (p === '/termos' || p === '/termos-de-uso') return 'termos';
    if (p === '/regulamento') return 'regulamento';
    return 'inicio';
  });

  function navegar(destino: Secao) {
    setSecao(destino);
    const rotaMap: Record<Secao, string> = {
      inicio: '/',
      mapa: '/mapa',
      artistas: '/artistas',
      premios: '/premios',
      regulamento: '/regulamento',
      privacidade: '/privacidade',
      termos: '/termos',
    };
    try {
      window.history.pushState({}, '', rotaMap[destino]);
    } catch {
      // ignora em contextos restritos
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }
  const [visao, setVisao] = useState<any>(null);
  const [mapaDados, setMapaDados] = useState<{
    rodada: any;
    categorias: Array<{ categoria: string; total: number }>;
    artistas: any[];
    pontos: PontoPublico[];
  } | null>(null);
  const [artistas, setArtistas] = useState<any[]>([]);
  const [premiosDados, setPremiosDados] = useState<any>(null);
  const [rankingDados, setRankingDados] = useState<any>(null);

  const [filtroCat, setFiltroCat] = useState('TODAS');
  const [filtroArtista, setFiltroArtista] = useState('TODOS');
  const [artistaModal, setArtistaModal] = useState<any>(null);

  useEffect(() => {
    if (rotaLink || rotaFotoPremio) return;
    Promise.all([
      fetch(apiUrl('/api/publico/visao-geral')).then((r) => r.json()),
      fetch(apiUrl('/api/publico/mapa-rodada')).then((r) => r.json()),
      fetch(apiUrl('/api/publico/artistas')).then((r) => r.json()),
      fetch(apiUrl('/api/publico/premios')).then((r) => r.json()),
      fetch(apiUrl('/api/publico/ranking')).then((r) => r.json()),
    ])
      .then(([v, m, a, p, rk]) => {
        setVisao(v);
        setMapaDados(m);
        setArtistas(Array.isArray(a) ? a : []);
        setPremiosDados(p);
        setRankingDados(rk);
      })
      .catch(() => {});
  }, [rotaLink]);

  const obraDestaqueVisual = useMemo(() => {
    const artistasVisuais = artistas.filter(
      (a) =>
        String(a.linguagem_sigla || '').toUpperCase() === 'ART' ||
        /visuais/i.test(String(a.linguagem_nome || ''))
    );

    const candidatoPreferido = artistasVisuais.find((a) =>
      (a.obras || []).some((o: any) => /monalisa/i.test(String(o.titulo || '')) && o.arquivo_url)
    );
    const obraPreferida = candidatoPreferido?.obras?.find(
      (o: any) => /monalisa/i.test(String(o.titulo || '')) && o.arquivo_url
    );

    if (candidatoPreferido && obraPreferida) {
      return {
        tituloObra: obraPreferida.titulo,
        nomeArtista: candidatoPreferido.nome_artistico,
        linguagemSigla: candidatoPreferido.linguagem_sigla || 'ART',
        ehBonus: Boolean(obraPreferida.eh_bonus),
        arquivoUrl: apiUrl(obraPreferida.arquivo_url),
        artistaObj: candidatoPreferido,
      };
    }

    for (const artista of artistasVisuais) {
      const obraComArquivo = (artista.obras || []).find((o: any) => Boolean(o.arquivo_url));
      if (obraComArquivo) {
        return {
          tituloObra: obraComArquivo.titulo,
          nomeArtista: artista.nome_artistico,
          linguagemSigla: artista.linguagem_sigla || 'ART',
          ehBonus: Boolean(obraComArquivo.eh_bonus),
          arquivoUrl: apiUrl(obraComArquivo.arquivo_url),
          artistaObj: artista,
        };
      }
    }

    return {
      tituloObra: 'Monalisa',
      nomeArtista: 'Leonardo Davinci',
      linguagemSigla: 'ART',
      ehBonus: false,
      arquivoUrl: apiUrl('/api/midia/obras_1798705376215_8676f05a_LeonardodaVinci_Monalisa.png'),
      artistaObj: null,
    };
  }, [artistas]);

  const pontosFiltrados = useMemo(() => {
    const lista = mapaDados?.pontos || [];
    return lista.filter((p) => {
      if (filtroCat !== 'TODAS' && p.categoria !== filtroCat) return false;
      if (filtroArtista !== 'TODOS' && String(p.artista_id) !== filtroArtista) return false;
      return true;
    });
  }, [mapaDados, filtroCat, filtroArtista]);

  if (rotaFotoPremio) {
    return (
      <SharedPrizePhotoPage
        codigo={rotaFotoPremio}
        onVoltarHome={() => {
          window.history.pushState({}, '', '/');
          setRotaFotoPremio(null);
        }}
      />
    );
  }

  if (rotaLink) {
    return (
      <SharedCardPage
        codigo={rotaLink}
        onVoltarHome={() => {
          window.history.pushState({}, '', '/');
          setRotaLink(null);
        }}
      />
    );
  }

  const nav: Array<{ id: Secao; label: string; icon: React.ReactNode }> = [
    { id: 'inicio', label: 'Início', icon: <Sparkles className="w-4 h-4" /> },
    { id: 'mapa', label: 'Mapa da Rodada', icon: <MapPin className="w-4 h-4" /> },
    { id: 'artistas', label: 'Artistas (B.O.A.)', icon: <Palette className="w-4 h-4" /> },
    { id: 'premios', label: 'Prêmios & Ranking', icon: <Trophy className="w-4 h-4" /> },
    { id: 'regulamento', label: 'Regulamento', icon: <FileText className="w-4 h-4" /> },
  ];

  return (
    <div className="min-h-screen flex flex-col bg-[#FAFBFD]">
      {/* Navegação superior */}
      <header className="sticky top-0 z-30 bg-white/95 backdrop-blur-md border-b border-slate-200/80">
        <div className="max-w-7xl mx-auto px-5 py-3.5 flex flex-wrap items-center justify-between gap-4">
          <button
            onClick={() => navegar('inicio')}
            className="flex items-center gap-2.5 cursor-pointer"
          >
            <img src="/logotipo-color.png" alt="Artdoor" className="h-9 object-contain" />
          </button>

          <nav className="flex items-center gap-1 overflow-x-auto">
            {nav.map((item) => (
              <button
                key={item.id}
                onClick={() => navegar(item.id)}
                className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold whitespace-nowrap transition cursor-pointer ${
                  secao === item.id
                    ? 'bg-[#1E2C3E] text-white'
                    : 'text-slate-600 hover:bg-slate-100 hover:text-[#1E2C3E]'
                }`}
              >
                {item.icon}
                <span>{item.label}</span>
              </button>
            ))}
          </nav>

          <a
            href={PORTAL_URLS.app}
            target="_blank"
            rel="noreferrer"
            className="hidden lg:inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[#E04428] hover:bg-[#C8381E] text-white text-xs font-bold shadow-xs transition"
          >
            <Smartphone className="w-4 h-4" />
            Abrir App Artdoor
          </a>
        </div>
      </header>

      {/* Conteúdo */}
      <main className="flex-1">
        {/* ================= INÍCIO ================= */}
        {secao === 'inicio' && (
          <div>
            {/* Hero */}
            <section className="bg-gradient-to-br from-[#1E2C3E] via-[#1B2B40] to-[#111C2B] text-white py-14 sm:py-20 px-5">
              <div className="max-w-7xl mx-auto grid lg:grid-cols-12 gap-12 items-center">
                <div className="lg:col-span-7 space-y-6">
                  <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-white/10 border border-white/15 text-xs font-bold text-[#F7C631]">
                    <MapPin className="w-3.5 h-3.5 text-[#E04428]" />
                    <span>
                      {visao?.cidade?.nome || 'Salvador'} • {visao?.mostra?.codigo || 'Mostra Ativa'}
                    </span>
                  </div>

                  <h1 className="text-4xl sm:text-5xl font-black leading-[1.1] tracking-tight">
                    A cidade inteira vira uma{' '}
                    <span className="text-[#F7C631]">galeria de arte</span> no seu bolso.
                  </h1>

                  <p className="text-base sm:text-lg text-slate-300 max-w-2xl leading-relaxed">
                    Caminhe pela cidade, descubra obras de artistas contemporâneos e clássicos em pontos
                    geolocalizados, colecione cartas dupla face no seu álbum, compartilhe com amigos e troque
                    sua pontuação por ingressos de teatro, cinema, shows e livros.
                  </p>

                  <div className="flex flex-wrap items-center gap-3 pt-2">
                    <a
                      href={PORTAL_URLS.app}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-2 px-6 py-3.5 rounded-xl bg-[#E04428] hover:bg-[#C8381E] text-white font-extrabold text-sm shadow-lg transition"
                    >
                      <Smartphone className="w-4 h-4" />
                      Jogar no App Mobile
                    </a>
                    <button
                      onClick={() => setSecao('mapa')}
                      className="inline-flex items-center gap-2 px-5 py-3.5 rounded-xl bg-white/10 hover:bg-white/20 border border-white/20 text-white font-bold text-sm transition cursor-pointer"
                    >
                      <Compass className="w-4 h-4 text-[#F7C631]" />
                      Ver Mapa da Rodada
                    </button>
                  </div>

                  {/* Números reais do Supabase */}
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-4">
                    <div className="rounded-2xl bg-white/8 border border-white/10 p-4">
                      <div className="text-2xl font-black text-[#F7C631]">
                        {(visao?.numeros?.pontos_ativos ?? 2291).toLocaleString('pt-BR')}
                      </div>
                      <div className="text-xs text-slate-300 mt-0.5">Pontos de Arte</div>
                    </div>
                    <div className="rounded-2xl bg-white/8 border border-white/10 p-4">
                      <div className="text-2xl font-black text-white">13</div>
                      <div className="text-xs text-slate-300 mt-0.5">Rodadas por Mostra</div>
                    </div>
                    <div className="rounded-2xl bg-white/8 border border-white/10 p-4">
                      <div className="text-2xl font-black text-white">{visao?.numeros?.artistas_boa ?? 4}</div>
                      <div className="text-xs text-slate-300 mt-0.5">Artistas no B.O.A.</div>
                    </div>
                    <div className="rounded-2xl bg-white/8 border border-white/10 p-4">
                      <div className="text-2xl font-black text-[#38BDF8]">2×</div>
                      <div className="text-xs text-slate-300 mt-0.5">Pontos no 1º clique</div>
                    </div>
                  </div>
                </div>

                {/* Carta Dupla Face 3D interativa direto na capa! */}
                <div className="lg:col-span-5 flex flex-col items-center">
                  <Card3DWeb
                    tituloObra={obraDestaqueVisual.tituloObra}
                    nomeArtista={obraDestaqueVisual.nomeArtista}
                    linguagemSigla={obraDestaqueVisual.linguagemSigla}
                    ehBonus={obraDestaqueVisual.ehBonus}
                    arquivoUrl={obraDestaqueVisual.arquivoUrl}
                    anuncioTitulo={`Baixe o App Artdoor e aproveite a Cultura de ${visao?.cidade?.nome || 'Salvador'}.`}
                    anuncioTipo="institucional_artdoor"
                    anuncioCta={PORTAL_URLS.app}
                    pontoBairro="Barra"
                    onClickArtista={() => {
                      if (obraDestaqueVisual.artistaObj) {
                        setArtistaModal(obraDestaqueVisual.artistaObj);
                      } else {
                        setSecao('artistas');
                      }
                    }}
                  />
                  <p className="text-xs text-slate-300 mt-3 text-center max-w-xs">
                    Experimente clicar na carta acima: frente com a obra de artes visuais, verso com o anúncio do ponto.
                  </p>
                </div>
              </div>
            </section>

            {/* Como funciona (4 passos) */}
            <section className="max-w-7xl mx-auto px-5 py-16">
              <div className="text-center max-w-2xl mx-auto mb-12">
                <span className="text-xs font-extrabold uppercase tracking-widest text-[#E04428]">COMO FUNCIONA</span>
                <h2 className="text-3xl font-black text-[#1E2C3E] mt-2">
                  Arte geolocalizada em 4 passos simples
                </h2>
              </div>

              <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-5">
                {[
                  {
                    icon: <MapPin className="w-6 h-6 text-[#E04428]" />,
                    titulo: '1. Circule pela cidade',
                    texto: 'Ao passar dentro do raio de um Ponto de Arte (ou rastrear pela aba Radar), você recebe o alerta para coletar.',
                  },
                  {
                    icon: <Palette className="w-6 h-6 text-[#0088CC]" />,
                    titulo: '2. Complete o Álbum',
                    texto: 'Cada artista tem 4 obras regulares nos pontos + 1 Obra Bônus desbloqueada automaticamente ao completar o conjunto.',
                  },
                  {
                    icon: <Share2 className="w-6 h-6 text-emerald-600" />,
                    titulo: '3. Compartilhe (2×)',
                    texto: 'Envie sua carta dupla face no WhatsApp, Instagram ou Facebook com link rastreável e ganhe pontuação em dobro no 1º clique válido.',
                  },
                  {
                    icon: <Gift className="w-6 h-6 text-amber-500" />,
                    titulo: '4. Resgate no Drop Cultural',
                    texto: 'Troque seus pontos no Drop Cultural (toda quinta às 19h) por ingressos de teatro, cinema, livros ou assinaturas culturais — debitando apenas o valor fixo do prêmio!',
                  },
                ].map((step) => (
                  <div key={step.titulo} className="bg-white rounded-2xl border border-slate-200 p-6 shadow-xs">
                    <div className="w-12 h-12 rounded-2xl bg-slate-50 border border-slate-100 flex items-center justify-center mb-4">
                      {step.icon}
                    </div>
                    <h3 className="font-extrabold text-[#1E2C3E] text-base">{step.titulo}</h3>
                    <p className="text-sm text-slate-600 mt-2 leading-relaxed">{step.texto}</p>
                  </div>
                ))}
              </div>
            </section>

            {/* Chamada para Anunciantes & Parceiros Culturais */}
            <section className="max-w-7xl mx-auto px-5 pb-16">
              <div className="grid md:grid-cols-2 gap-6">
                <div className="bg-[#1E2C3E] text-white rounded-3xl p-8 flex flex-col justify-between">
                  <div>
                    <div className="inline-flex items-center gap-2 text-xs font-bold text-[#F7C631] uppercase">
                      <Megaphone className="w-4 h-4" /> Para Marcas e Agências
                    </div>
                    <h3 className="text-2xl font-black mt-2">Anuncie com responsabilidade cultural</h3>
                    <p className="text-sm text-slate-300 mt-3 leading-relaxed">
                      Escolha pontos exatos no mapa da cidade, associe sua marca ao verso de cartas de arte colecionáveis
                      e acompanhe relatórios de alcance, giros da carta e cliques externos em PDF — 100% conforme a LGPD.
                    </p>
                  </div>
                  <div className="mt-6">
                    <a
                      href={PORTAL_URLS.anunciantes}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#E04428] hover:bg-[#C8381E] text-white text-xs font-bold transition"
                    >
                      Acessar Portal do Anunciante →
                    </a>
                  </div>
                </div>

                <div className="bg-white border border-slate-200 rounded-3xl p-8 flex flex-col justify-between shadow-xs">
                  <div>
                    <div className="inline-flex items-center gap-2 text-xs font-bold text-[#0088CC] uppercase">
                      <Handshake className="w-4 h-4" /> Para Teatros, Cinemas, Livrarias e Shows
                    </div>
                    <h3 className="text-2xl font-black text-[#1E2C3E] mt-2">Seja um Parceiro Cultural</h3>
                    <p className="text-sm text-slate-600 mt-3 leading-relaxed">
                      Disponibilize ingressos, livros ou experiências culturais como prêmios das rodadas semanais e
                      receba pontos geolocalizados de divulgação em contrapartida, com validador próprio de vouchers.
                    </p>
                  </div>
                  <div className="mt-6">
                    <a
                      href={PORTAL_URLS.parceiros}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#1E2C3E] hover:bg-[#0088CC] text-white text-xs font-bold transition"
                    >
                      Acessar Portal do Parceiro Cultural →
                    </a>
                  </div>
                </div>
              </div>
            </section>
          </div>
        )}

        {/* ================= MAPA DA RODADA ================= */}
        {secao === 'mapa' && (
          <section className="max-w-7xl mx-auto px-5 py-10 space-y-5">
            <div className="flex flex-wrap items-end justify-between gap-4">
              <div>
                <span className="text-xs font-extrabold uppercase tracking-wider text-[#E04428]">
                  GEOLOCALIZAÇÃO DA RODADA
                </span>
                <h2 className="text-2xl sm:text-3xl font-black text-[#1E2C3E] mt-1">
                  Mapa de Pontos de Arte — {visao?.cidade?.nome || 'Salvador'}
                </h2>
                <p className="text-sm text-slate-500 mt-1">
                  {mapaDados?.rodada
                    ? `Rodada ${mapaDados.rodada.codigo} (${mapaDados.rodada.data_inicio} a ${mapaDados.rodada.data_fim}) • Virada toda segunda-feira`
                    : 'Consulte onde cada artista está exposto nesta rodada.'}
                </p>
              </div>

              <div className="flex flex-wrap gap-2.5">
                <select
                  value={filtroCat}
                  onChange={(e) => setFiltroCat(e.target.value)}
                  className="px-3.5 py-2 rounded-xl border border-slate-300 bg-white text-sm"
                >
                  <option value="TODAS">Todas as categorias ({pontosFiltrados.length} pts)</option>
                  {(mapaDados?.categorias || []).map((c) => (
                    <option key={c.categoria} value={c.categoria}>
                      {c.categoria} ({c.total})
                    </option>
                  ))}
                </select>

                <select
                  value={filtroArtista}
                  onChange={(e) => setFiltroArtista(e.target.value)}
                  className="px-3.5 py-2 rounded-xl border border-slate-300 bg-white text-sm"
                >
                  <option value="TODOS">Todos os artistas</option>
                  {(mapaDados?.artistas || []).map((a) => (
                    <option key={a.id} value={String(a.id)}>
                      {a.nome_artistico} [{a.linguagem_sigla}]
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <PublicMap pontos={pontosFiltrados} />
          </section>
        )}

        {/* ================= ARTISTAS (B.O.A.) ================= */}
        {secao === 'artistas' && (
          <section className="max-w-7xl mx-auto px-5 py-10 space-y-6">
            <div>
              <span className="text-xs font-extrabold uppercase tracking-wider text-[#0088CC]">
                BANCO DE OBRAS DE ARTE (B.O.A.)
              </span>
              <h2 className="text-2xl sm:text-3xl font-black text-[#1E2C3E] mt-1">Artistas da Mostra</h2>
              <p className="text-sm text-slate-500 mt-1">
                Alimentado automaticamente pelo cadastro da curadoria • Clique em qualquer artista para ver sua página completa.
              </p>
            </div>

            <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-5">
              {artistas.map((a) => (
                <button
                  key={a.id}
                  onClick={() => setArtistaModal(a)}
                  className="text-left bg-white rounded-2xl border border-slate-200 hover:border-[#0088CC] shadow-xs hover:shadow-md transition p-5 flex flex-col justify-between cursor-pointer"
                >
                  <div>
                    {a.foto_url ? (
                      <img
                        src={apiUrl(a.foto_url)}
                        alt={a.nome_artistico}
                        className="w-16 h-16 rounded-2xl object-cover border border-slate-200 shadow-xs mb-4 bg-slate-100"
                      />
                    ) : (
                      <div className="w-16 h-16 rounded-2xl bg-[#1E2C3E] text-[#F7C631] flex items-center justify-center font-black text-xl mb-4">
                        {String(a.nome_artistico || 'A').slice(0, 2).toUpperCase()}
                      </div>
                    )}
                    <h3 className="font-extrabold text-lg text-[#1E2C3E]">{a.nome_artistico}</h3>
                    <div className="flex flex-wrap gap-1.5 mt-1.5">
                      <span className="px-2 py-0.5 rounded-md bg-blue-50 text-[#0088CC] text-[11px] font-bold">
                        {a.linguagem_nome} ({a.linguagem_sigla})
                      </span>
                      <span className="px-2 py-0.5 rounded-md bg-slate-100 text-slate-600 text-[11px]">
                        {a.dominio_publico ? 'Domínio Público' : 'Contemporâneo'}
                      </span>
                    </div>
                    <p className="text-xs text-slate-600 mt-3 line-clamp-3 leading-relaxed">
                      {a.minibio || 'Artista selecionado pela curadoria do Artdoor.'}
                    </p>
                  </div>
                  <div className="mt-4 pt-3 border-t border-slate-100 flex items-center justify-between text-xs font-bold text-[#E04428]">
                    <span>{a.obras?.length || 5} obras (4 + 1 Bônus)</span>
                    <span>Ver perfil →</span>
                  </div>
                </button>
              ))}
            </div>
          </section>
        )}

        {/* ================= PRÊMIOS & RANKING (LGPD) ================= */}
        {secao === 'premios' && (
          <section className="max-w-7xl mx-auto px-5 py-10 space-y-8">
            <div className="grid lg:grid-cols-5 gap-6">
              {/* Vitrine de Prêmios */}
              <div className="lg:col-span-2 space-y-4">
                <div>
                  <span className="text-xs font-extrabold uppercase tracking-wider text-[#E04428]">
                    CLUBE DE PONTOS • DROP CULTURAL ({premiosDados?.drop_config?.dia_semana || 'quinta'} ÀS{' '}
                    {premiosDados?.drop_config?.horario || '19:00'})
                  </span>
                  <h2 className="text-2xl font-black text-[#1E2C3E] mt-1">Vitrine de Produtos Culturais</h2>
                </div>

                {(premiosDados?.premios || []).map((pr: any) => (
                  <div key={pr.id} className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs space-y-2">
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex items-start gap-3">
                        <div className="w-10 h-10 rounded-xl bg-red-50 text-[#E04428] flex items-center justify-center shrink-0">
                          <Gift className="w-5 h-5" />
                        </div>
                        <div>
                          <h3 className="font-extrabold text-[#1E2C3E]">{pr.nome}</h3>
                          <p className="text-xs text-slate-500">
                            {pr.parceiro_nome || 'Parceiro Cultural'} •{' '}
                            {pr.rodada_codigo ? `Rodada ${pr.rodada_codigo}` : 'Especial 13ª Rodada'}
                          </p>
                        </div>
                      </div>
                      <span className="px-2.5 py-1 rounded-xl bg-blue-50 text-[#0088CC] text-xs font-black shrink-0">
                        {pr.custo_pontos ?? 300} pts
                      </span>
                    </div>
                    {pr.descricao && <p className="text-xs text-slate-600 leading-relaxed">{pr.descricao}</p>}
                    <div className="pt-2 text-xs font-bold text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-xl px-3 py-1.5">
                      Estoque: restam {pr.estoque_disponivel ?? pr.estoque_total ?? 5} de {pr.estoque_total ?? 5} unidade(s) • Ordem de resgate no Drop
                    </div>
                  </div>
                ))}

                {/* Ganhadores Recentes (mascarados LGPD) */}
                {(rankingDados?.ganhadores_recentes || []).length > 0 && (
                  <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs">
                    <h3 className="font-extrabold text-sm text-[#1E2C3E] mb-3">Ganhadores Recentes (LGPD)</h3>
                    <div className="divide-y divide-slate-100 text-xs">
                      {rankingDados.ganhadores_recentes.map((g: any, idx: number) => (
                        <div key={idx} className="py-2.5">
                          <div className="font-bold text-[#1E2C3E]">
                            {g.nome_mascarado} <span className="font-mono text-slate-400">({g.email_mascarado})</span>
                          </div>
                          <div className="text-slate-600 mt-0.5">
                            {g.premio_nome} • {g.parceiro_nome}
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>

              {/* Ranking Geral Mascarado (LGPD — sem CPF!) */}
              <div className="lg:col-span-3 bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden h-fit">
                <div className="bg-[#1E2C3E] text-white px-6 py-4 flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h2 className="font-extrabold text-lg flex items-center gap-2">
                      <Trophy className="w-5 h-5 text-[#F7C631]" />
                      Hall de Colecionadores — Ranking Honorífico ({rankingDados?.mostra?.codigo || 'Salvador'})
                    </h2>
                    <p className="text-xs text-slate-300 mt-0.5">
                      Placar social honorífico (dados mascarados conforme LGPD) • Resgates ocorrem por pontuação fixa na Vitrine do Drop Cultural.
                    </p>
                  </div>
                  <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-white/10 text-[11px] font-bold">
                    <ShieldCheck className="w-3.5 h-3.5 text-emerald-400" /> Sem exposição de CPF
                  </span>
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full text-left text-sm">
                    <thead className="bg-slate-50 text-xs uppercase text-slate-500 border-b border-slate-200">
                      <tr>
                        <th className="px-5 py-3">Posição</th>
                        <th className="px-5 py-3">Jogador</th>
                        <th className="px-5 py-3">Identificação Parcial</th>
                        <th className="px-5 py-3 text-right">Pontuação</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {(rankingDados?.ranking || []).length === 0 ? (
                        <tr>
                          <td colSpan={4} className="px-5 py-10 text-center text-slate-400 text-sm">
                            Nenhum participante pontuou nesta Mostra ainda.
                          </td>
                        </tr>
                      ) : (
                        rankingDados.ranking.map((r: any) => (
                          <tr key={r.posicao} className="hover:bg-slate-50">
                            <td className="px-5 py-3 font-black text-[#1E2C3E]">#{r.posicao}</td>
                            <td className="px-5 py-3 font-bold text-[#1E2C3E]">{r.nome_mascarado}</td>
                            <td className="px-5 py-3 font-mono text-xs text-slate-500">{r.email_mascarado}</td>
                            <td className="px-5 py-3 text-right font-mono font-extrabold text-[#E04428]">
                              {r.pontos} pts
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          </section>
        )}

        {/* ================= REGULAMENTO ================= */}
        {secao === 'regulamento' && (
          <section className="px-5 py-10">
            <RegulamentoSection />
          </section>
        )}

        {/* ================= POLÍTICA DE PRIVACIDADE (LGPD) ================= */}
        {secao === 'privacidade' && (
          <section className="px-5 py-10">
            <PoliticaPrivacidadeSection
              onIrTermos={() => navegar('termos')}
              onIrRegulamento={() => navegar('regulamento')}
            />
          </section>
        )}

        {/* ================= TERMOS DE USO ================= */}
        {secao === 'termos' && (
          <section className="px-5 py-10">
            <TermosUsoSection
              onIrPrivacidade={() => navegar('privacidade')}
              onIrRegulamento={() => navegar('regulamento')}
            />
          </section>
        )}
      </main>

      {/* Modal Página do Artista */}
      {artistaModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl shadow-2xl max-w-lg w-full p-6 space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3.5 min-w-0">
                {artistaModal.foto_url ? (
                  <img
                    src={apiUrl(artistaModal.foto_url)}
                    alt={artistaModal.nome_artistico}
                    className="w-16 h-16 rounded-2xl object-cover border border-slate-200 shadow-xs shrink-0 bg-slate-100"
                  />
                ) : (
                  <div className="w-16 h-16 rounded-2xl bg-[#1E2C3E] text-[#F7C631] flex items-center justify-center font-black text-xl shrink-0">
                    {String(artistaModal.nome_artistico || 'A').slice(0, 2).toUpperCase()}
                  </div>
                )}
                <div className="min-w-0">
                  <h3 className="text-xl font-black text-[#1E2C3E]">{artistaModal.nome_artistico}</h3>
                  <p className="text-xs text-slate-500">
                    {artistaModal.nome_completo} • {artistaModal.linguagem_nome}
                  </p>
                </div>
              </div>
              <button onClick={() => setArtistaModal(null)} className="text-slate-400 hover:text-slate-600 cursor-pointer shrink-0">
                <X className="w-5 h-5" />
              </button>
            </div>
            <p className="text-sm text-slate-700 leading-relaxed">{artistaModal.minibio}</p>
            <div className="border-t border-slate-100 pt-3">
              <div className="text-xs font-extrabold uppercase text-slate-500 mb-2">Obras na Mostra</div>
              <ul className="space-y-1.5 text-sm">
                {(artistaModal.obras || []).map((o: any, i: number) => (
                  <li key={o.id} className="flex items-center justify-between bg-slate-50 rounded-xl px-3 py-2">
                    <span className="font-medium text-[#1E2C3E]">
                      {i + 1}. {o.titulo}
                    </span>
                    {o.eh_bonus && (
                      <span className="px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 text-[10px] font-extrabold">
                        OBRA BÔNUS
                      </span>
                    )}
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </div>
      )}

      {/* Rodapé */}
      <footer className="bg-[#1E2C3E] text-slate-300 py-8 px-5 mt-8">
        <div className="max-w-7xl mx-auto flex flex-wrap items-center justify-between gap-4 text-xs">
          <div className="flex items-center gap-3">
            <img src="/logo-color.png" alt="Artdoor" className="h-8 bg-white rounded-lg p-1" />
            <div>
              <div className="font-bold text-white">Artdoor — Mídia com responsabilidade cultural</div>
              <div>Um projeto cultural administrado pela KEN • https://www.artdoor.com.br</div>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-4">
            <button onClick={() => navegar('regulamento')} className="hover:text-white cursor-pointer">
              Regulamento Oficial
            </button>
            <button onClick={() => navegar('termos')} className="hover:text-white cursor-pointer">
              Termos de Uso
            </button>
            <button onClick={() => navegar('privacidade')} className="hover:text-white cursor-pointer font-semibold text-emerald-300">
              Política de Privacidade (LGPD)
            </button>
            <a href={PORTAL_URLS.admin} target="_blank" rel="noreferrer" className="hover:text-white">
              Admin Artdoor
            </a>
          </div>
        </div>
      </footer>
    </div>
  );
};

export default App;
