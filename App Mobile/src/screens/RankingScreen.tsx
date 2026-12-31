import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Image,
  Linking,
  Modal,
  Platform,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { apiMobile } from '../api';
import { CORES } from '../theme';
import {
  carimbarFotoPremioWeb,
  gerarCodigoFotoPremio,
  selecionarFotoDispositivoWeb,
} from '../utils/photoStamp';
import { FormularioModal, type FormularioInterativoMobile } from '../components/FormularioModal';

interface RankingScreenProps {
  refreshKey: number;
  onPontosAtualizados: () => void;
}

export const RankingScreen: React.FC<RankingScreenProps> = ({ refreshKey, onPontosAtualizados }) => {
  const [dados, setDados] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [msg, setMsg] = useState('');
  const [erro, setErro] = useState('');
  const [voucherModal, setVoucherModal] = useState<any>(null);
  const [resgatandoId, setResgatandoId] = useState<number | null>(null);
  const [quizRespondido, setQuizRespondido] = useState(false);
  const [formulariosAtivos, setFormulariosAtivos] = useState<any[]>([]);
  const [formularioAberto, setFormularioAberto] = useState<FormularioInterativoMobile | null>(null);

  // Estado do Modal de Foto com o Prêmio (Câmera + Carimbo Galo/#artdoor/Link + Travas LGPD)
  const [fotoModalResgate, setFotoModalResgate] = useState<any>(null);
  const [fotoCodigoLink, setFotoCodigoLink] = useState('');
  const [fotoPreviewUrl, setFotoPreviewUrl] = useState('');
  const [fotoBlob, setFotoBlob] = useState<Blob | null>(null);
  const [processandoFoto, setProcessandoFoto] = useState(false);
  const [enviandoFoto, setEnviandoFoto] = useState(false);
  const [fotoEnviadaOk, setFotoEnviadaOk] = useState(false);
  const [fotoErro, setFotoErro] = useState('');
  const [fotoMsg, setFotoMsg] = useState('');
  const [declarouMaioridade, setDeclarouMaioridade] = useState(false);
  const [autorizouRepost, setAutorizouRepost] = useState(false);
  const blobsPorResgateRef = useRef<Map<number, Blob>>(new Map());

  function abrirModalFotoPremio(resgate: any) {
    setFotoModalResgate(resgate);
    setFotoCodigoLink(resgate?.foto_premio?.codigo_link || gerarCodigoFotoPremio());
    setFotoPreviewUrl(resgate?.foto_premio?.foto_url || '');
    setFotoBlob(null);
    setFotoEnviadaOk(false);
    setFotoErro('');
    setFotoMsg('');
    setDeclarouMaioridade(false);
    setAutorizouRepost(false);
  }

  async function capturarOuEscolherFoto(usarCamera: boolean) {
    setFotoErro('');
    setFotoMsg('');
    if (Platform.OS !== 'web') {
      setFotoErro('A captura com carimbo automático está pronta para o navegador móvel e será vinculada à câmera nativa na compilação EAS.');
      return;
    }
    const file = await selecionarFotoDispositivoWeb(usarCamera);
    if (!file) return;
    setProcessandoFoto(true);
    try {
      const hashtag = dados?.hashtag_cidade || '#artdoorsalvador';
      const siteBase = (dados?.site_base_url || 'https://artdoor-site.onrender.com').replace(/\/+$/, '');
      const cod = fotoCodigoLink || gerarCodigoFotoPremio();
      setFotoCodigoLink(cod);
      const linkCurto = `${siteBase}/p/${cod}`;
      const { blob, dataUrl } = await carimbarFotoPremioWeb(file, { hashtag, linkCurto });
      setFotoBlob(blob);
      setFotoPreviewUrl(dataUrl);
      setFotoMsg(`Carimbo aplicado automaticamente: galo Artdoor + ${hashtag} + link rastreável!`);
    } catch (e: any) {
      setFotoErro(e?.message || 'Não foi possível processar a foto.');
    } finally {
      setProcessandoFoto(false);
    }
  }

  async function compartilharFotoCarimbada() {
    if (!fotoModalResgate) return;
    setFotoErro('');
    const hashtag = dados?.hashtag_cidade || '#artdoorsalvador';
    const siteBase = (dados?.site_base_url || 'https://artdoor-site.onrender.com').replace(/\/+$/, '');
    const link = `${siteBase}/p/${fotoCodigoLink}`;
    const texto = `Ganhei "${fotoModalResgate.premio_nome}" jogando Artdoor! ${hashtag} ${link}`;

    if (Platform.OS === 'web' && typeof navigator !== 'undefined') {
      // IMPORTANTE (iOS Safari): navigator.share PRECISA ser a 1ª chamada assíncrona do clique,
      // sem await anterior (ex.: clipboard), senão o iOS perde o "gesto do usuário" e bloqueia a folha nativa!
      if (fotoBlob) {
        const arquivo = new File([fotoBlob], `artdoor-${fotoCodigoLink}.jpg`, { type: 'image/jpeg' });
        const navAny = navigator as any;
        if (typeof navAny.share === 'function') {
          try {
            if (!navAny.canShare || navAny.canShare({ files: [arquivo] })) {
              await navAny.share({
                files: [arquivo],
                title: `Artdoor • ${hashtag}`,
                text: texto,
              });
              setFotoMsg('Pronto! No menu do celular você pode postar no Instagram/WhatsApp ou tocar em "Salvar Imagem".');
              return;
            }
          } catch (err: any) {
            if (err?.name === 'AbortError') return; // usuário fechou a folha de compartilhamento
          }
        }
        // Fallback: dispara download direto anexado ao DOM
        baixarFotoCarimbada();
        return;
      }
      Linking.openURL(`https://wa.me/?text=${encodeURIComponent(texto)}`).catch(() => {});
    }
  }

  function baixarFotoCarimbada() {
    if (!fotoBlob || typeof document === 'undefined') return;
    const dlUrl = URL.createObjectURL(fotoBlob);
    const a = document.createElement('a');
    a.href = dlUrl;
    a.download = `artdoor-${fotoCodigoLink}.jpg`;
    a.style.display = 'none';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(() => URL.revokeObjectURL(dlUrl), 4000);
    setFotoMsg('Download iniciado! No iPhone, se preferir salvar direto na Galeria, use "Compartilhar → Salvar Imagem".');
  }

  async function copiarLegendaFoto() {
    if (!fotoModalResgate) return;
    const hashtag = dados?.hashtag_cidade || '#artdoorsalvador';
    const siteBase = (dados?.site_base_url || 'https://artdoor-site.onrender.com').replace(/\/+$/, '');
    const link = `${siteBase}/p/${fotoCodigoLink}`;
    const texto = `Ganhei "${fotoModalResgate.premio_nome}" jogando Artdoor! ${hashtag} ${link}`;
    try {
      if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(texto);
        setFotoMsg(`Legenda copiada! Cole na legenda do Instagram/TikTok para aparecer nas buscas por ${hashtag}.`);
      }
    } catch {
      setFotoMsg(`Copie e cole na legenda: ${texto}`);
    }
  }

  async function compartilharFotoEnviada(voucher: any) {
    const fp = voucher?.foto_premio;
    if (!fp) return;
    const hashtag = fp.hashtag || dados?.hashtag_cidade || '#artdoorsalvador';
    const link = fp.link_rastreavel || `${(dados?.site_base_url || 'https://artdoor-site.onrender.com').replace(/\/+$/, '')}/p/${fp.codigo_link}`;
    const texto = `Ganhei "${voucher.premio_nome}" jogando Artdoor! ${hashtag} ${link}`;

    if (Platform.OS === 'web' && typeof navigator !== 'undefined') {
      const navAny = navigator as any;
      // 1) Se o Blob carimbado está em memória (acabou de tirar nesta sessão), compartilha o ARQUIVO na 1ª linha sem await anterior (exigência do iOS Safari!)
      const cachedBlob = blobsPorResgateRef.current.get(Number(voucher.id));
      if (cachedBlob && typeof navAny.share === 'function') {
        try {
          const arquivo = new File([cachedBlob], `artdoor-${fp.codigo_link}.jpg`, { type: 'image/jpeg' });
          if (!navAny.canShare || navAny.canShare({ files: [arquivo] })) {
            await navAny.share({ files: [arquivo], title: `Artdoor • ${hashtag}`, text: texto });
            setMsg('Menu de compartilhamento aberto!');
            return;
          }
        } catch (err: any) {
          if (err?.name === 'AbortError') return;
        }
      }
      // 2) Se não está em memória, abre o share nativo com o link imediatamente (sem await fetch antes, para não ser bloqueado pelo iOS Safari)
      if (typeof navAny.share === 'function') {
        try {
          await navAny.share({ title: `Artdoor • ${hashtag}`, text: texto, url: link });
          return;
        } catch (err: any) {
          if (err?.name === 'AbortError') return;
        }
      }
      Linking.openURL(`https://wa.me/?text=${encodeURIComponent(texto)}`).catch(() => {});
    }
  }

  async function copiarLegendaVoucher(voucher: any) {
    const fp = voucher?.foto_premio;
    if (!fp) return;
    const hashtag = fp.hashtag || dados?.hashtag_cidade || '#artdoorsalvador';
    const link = fp.link_rastreavel || `${(dados?.site_base_url || 'https://artdoor-site.onrender.com').replace(/\/+$/, '')}/p/${fp.codigo_link}`;
    const texto = `Ganhei "${voucher.premio_nome}" jogando Artdoor! ${hashtag} ${link}`;
    try {
      if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(texto);
        setMsg(`Legenda copiada! Cole no Instagram/TikTok para aparecer nas buscas por ${hashtag}.`);
      }
    } catch {
      setMsg(`Copie e cole: ${texto}`);
    }
  }

  async function enviarFotoParaAprovacao() {
    if (!fotoModalResgate) return;
    setFotoErro('');
    setFotoMsg('');
    if (!fotoBlob) {
      setFotoErro('Tire uma foto com a câmera ou selecione da galeria primeiro.');
      return;
    }
    if (!declarouMaioridade) {
      setFotoErro('Marque a declaração obrigatória de maioridade / privacidade (LGPD) antes de enviar.');
      return;
    }

    setEnviandoFoto(true);
    try {
      const form = new FormData();
      form.append('foto', fotoBlob, `artdoor_${fotoCodigoLink}.jpg`);
      form.append('resgate_id', String(fotoModalResgate.id));
      form.append('codigo_link', fotoCodigoLink);
      form.append('declarou_maioridade', 'true');
      form.append('autorizou_repost', autorizouRepost ? 'true' : 'false');

      const res = await apiMobile('/api/mobile/premios/foto', {
        method: 'POST',
        body: form,
      });
      blobsPorResgateRef.current.set(Number(fotoModalResgate.id), fotoBlob);
      setFotoEnviadaOk(true);
      setFotoMsg(
        res.mensagem ||
          'Foto enviada para aprovação da KEN! Agora toque em "Compartilhar / Salvar na Galeria" abaixo para postar nas suas redes.'
      );
      setMsg(res.mensagem || 'Foto enviada para aprovação da KEN!');
      await carregar();
    } catch (e: any) {
      setFotoErro(e?.message || 'Erro ao enviar foto para aprovação.');
    } finally {
      setEnviandoFoto(false);
    }
  }

  const carregar = useCallback(async () => {
    setLoading(true);
    try {
      const [res, forms] = await Promise.all([
        apiMobile('/api/mobile/ranking'),
        apiMobile('/api/mobile/formularios').catch(() => []),
      ]);
      setDados(res);
      setFormulariosAtivos(Array.isArray(forms) ? forms : []);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    carregar();
  }, [carregar, refreshKey]);

  async function resgatarPremio(premio: any) {
    setMsg('');
    setErro('');
    setResgatandoId(premio.id);
    try {
      const res = await apiMobile('/api/mobile/resgatar-premio', {
        method: 'POST',
        body: JSON.stringify({ premio_id: premio.id }),
      });
      setVoucherModal({ ...res, premio_nome: premio.nome, parceiro_nome: premio.parceiro_nome });
      setMsg(
        `Voucher ${res.codigo_voucher} gerado! Você trocou ${res.pontos_trocados} pts e continua com ${res.saldo_restante} pts na carteira.`
      );
      onPontosAtualizados();
      await carregar();
    } catch (e: any) {
      setErro(e.message);
    } finally {
      setResgatandoId(null);
    }
  }

  async function responderQuiz(opcao: string) {
    setMsg('');
    setErro('');
    try {
      const res = await apiMobile('/api/mobile/quiz/responder', {
        method: 'POST',
        body: JSON.stringify({ titulo_quiz: 'Quiz Cultural — Arte em Salvador', resposta: opcao }),
      });
      setQuizRespondido(true);
      setMsg(`Obrigado por participar do Quiz! +${res.pontos_ganhos} pts creditados no seu Extrato.`);
      onPontosAtualizados();
      await carregar();
    } catch (e: any) {
      setErro(e.message);
    }
  }

  const drop = dados?.drop_config || { dia_semana: 'quinta', horario: '19:00', aberto_agora: true };
  const saldo = Number(dados?.minha_pontuacao ?? 0);

  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={styles.scroll}
      refreshControl={<RefreshControl refreshing={loading} onRefresh={carregar} />}
    >
      {/* Placar: Ranking Honorífico (Hall de Colecionadores — estilo Duolingo/Strava) + Saldo de Pontos */}
      <View style={styles.scoreHero}>
        <Text style={styles.heroTag}>HALL DE COLECIONADORES (RANKING HONORÍFICO) • {dados?.mostra?.codigo || 'SALVADOR'}</Text>

        {dados?.apenas_colecionador ? (
          <View style={styles.collectorNotice}>
            <Ionicons name="eye-off-outline" size={18} color={CORES.yellow} />
            <Text style={styles.collectorText}>
              Modo "Apenas Colecionador" ativo. Desative no Perfil para acumular saldo e resgatar recompensas no Drop Cultural.
            </Text>
          </View>
        ) : (
          <View style={styles.placarRow}>
            <View style={styles.placarCol}>
              <Ionicons name="trophy" size={22} color={CORES.yellow} />
              <Text style={styles.placarLabel}>Top 1 da Cidade</Text>
              <Text style={styles.placarNum}>{dados?.primeiro_colocado_pontos ?? 0}</Text>
              <Text style={styles.placarUnit}>pontos</Text>
            </View>
            <View style={styles.placarDiv} />
            <View style={styles.placarCol}>
              <Ionicons name="wallet-outline" size={22} color="#38BDF8" />
              <Text style={styles.placarLabel}>
                Seu Saldo {dados?.minha_posicao ? `(#${dados.minha_posicao})` : ''}
              </Text>
              <Text style={styles.placarNum}>{saldo}</Text>
              <Text style={styles.placarUnit}>pts disponíveis</Text>
            </View>
          </View>
        )}

        <View style={styles.dropBanner}>
          <Ionicons name="flash" size={14} color={CORES.yellow} />
          <Text style={styles.dropBannerText}>
            Drop Cultural toda {drop.dia_semana}-feira às {drop.horario} •{' '}
            {drop.aberto_agora ? 'VITRINE ABERTA PARA RESGATE' : 'EM MODO PRÉVIA'}
          </Text>
        </View>
      </View>

      {msg ? (
        <View style={styles.okBox}>
          <Text style={styles.okText}>{msg}</Text>
        </View>
      ) : null}
      {erro ? (
        <View style={styles.errBox}>
          <Text style={styles.errText}>{erro}</Text>
        </View>
      ) : null}

      {/* Vitrine do Clube de Pontos (Drop Cultural com custo fixo e estoque em tempo real) */}
      <Text style={styles.sectionTitle}>Vitrine do Drop Cultural (Troque seus Pontos)</Text>
      {loading && !dados ? (
        <ActivityIndicator color={CORES.coral} />
      ) : (dados?.premios || []).length === 0 ? (
        <View style={styles.emptyBox}>
          <Text style={styles.emptyText}>Nenhum produto cultural disponível nesta Mostra ainda.</Text>
        </View>
      ) : (
        (dados?.premios || []).map((pr: any) => {
          const custo = Number(pr.custo_pontos ?? 300);
          const estDisp = Number(pr.estoque_disponivel ?? 0);
          const estTotal = Number(pr.estoque_total ?? 5);
          const faltam = Math.max(0, custo - saldo);
          const esgotado = estDisp <= 0;
          const bloqueadoDrop = !pr.liberado_agora;
          const desabilitado =
            Boolean(dados?.apenas_colecionador) ||
            resgatandoId === pr.id ||
            esgotado ||
            bloqueadoDrop ||
            faltam > 0;

          let btnLabel = `Resgatar por ${custo} pts`;
          if (dados?.apenas_colecionador) btnLabel = 'Indisponível (Modo Colecionador)';
          else if (esgotado) btnLabel = 'Esgotado nesta rodada';
          else if (bloqueadoDrop) btnLabel = `Abre ${drop.dia_semana} às ${drop.horario}`;
          else if (faltam > 0) btnLabel = `Faltam ${faltam} pts (custa ${custo} pts)`;

          return (
            <View key={pr.id} style={styles.premioCard}>
              <View style={styles.premioHeader}>
                <Ionicons name="gift" size={20} color={CORES.coral} />
                <View style={{ flex: 1 }}>
                  <Text style={styles.premioNome}>{pr.nome}</Text>
                  <Text style={styles.premioMeta}>
                    {pr.parceiro_nome || 'Parceiro Cultural'} •{' '}
                    {pr.rodada_codigo ? `Rodada ${pr.rodada_codigo}` : 'Especial de Encerramento (13ª Rodada)'}
                  </Text>
                </View>
                <View style={styles.precoPill}>
                  <Text style={styles.precoPillText}>{custo} pts</Text>
                </View>
              </View>

              {pr.descricao ? <Text style={styles.premioDesc}>{pr.descricao}</Text> : null}

              <View style={styles.premioFooter}>
                <View style={styles.estoqueRow}>
                  <Text style={[styles.estoqueText, esgotado && { color: CORES.coral }]}>
                    {esgotado
                      ? 'Estoque esgotado nesta rodada (seus pontos continuam salvos)'
                      : `Estoque: restam ${estDisp} de ${estTotal} unidade(s) • Ordem de resgate`}
                  </Text>
                </View>
                <TouchableOpacity
                  disabled={desabilitado}
                  style={[styles.resgatarBtn, desabilitado && styles.resgatarBtnDisabled]}
                  onPress={() => resgatarPremio(pr)}
                >
                  {resgatandoId === pr.id ? (
                    <ActivityIndicator color="#FFF" size="small" />
                  ) : (
                    <Text style={styles.resgatarBtnText}>{btnLabel}</Text>
                  )}
                </TouchableOpacity>
              </View>
            </View>
          );
        })
      )}

      {/* Meus Vouchers Resgatados + Foto com o Prêmio (+30 pts) */}
      {(dados?.meus_resgates || []).length > 0 && (
        <>
          <Text style={styles.sectionTitle}>Meus Vouchers para Bilheteria / Balcão</Text>
          {dados.meus_resgates.map((v: any) => {
            const fp = v.foto_premio;
            const ptsFoto = dados?.pontos_foto_premio ?? 30;
            const hashCidade = dados?.hashtag_cidade || '#artdoorsalvador';
            return (
              <View key={v.id} style={styles.voucherCardWrap}>
                <View style={styles.voucherCardTop}>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.voucherCode}>{v.codigo_voucher}</Text>
                    <Text style={styles.voucherTitle}>{v.premio_nome}</Text>
                    <Text style={styles.voucherSub}>
                      {v.parceiro_nome || 'Parceiro Artdoor'} • Trocou {v.pontos_trocados} pts
                    </Text>
                  </View>
                  <View style={styles.voucherBadge}>
                    <Text style={styles.voucherBadgeText}>{v.status}</Text>
                  </View>
                </View>

                <View style={styles.voucherPhotoRow}>
                  {fp?.status === 'aprovada' ? (
                    <>
                      <View style={styles.fotoStatusOk}>
                        <Ionicons name="checkmark-circle" size={16} color="#166534" />
                        <Text style={styles.fotoStatusOkText}>
                          Foto aprovada (+{fp.pontos_creditados} pts) • {fp.hashtag}
                        </Text>
                      </View>
                      <View style={styles.cameraActionsRow}>
                        <TouchableOpacity
                          style={styles.voucherShareBtn}
                          onPress={() => compartilharFotoEnviada(v)}
                        >
                          <Ionicons name="share-social" size={14} color="#FFF" />
                          <Text style={styles.voucherShareBtnText}>Compartilhar foto</Text>
                        </TouchableOpacity>
                        <TouchableOpacity
                          style={styles.copyLegendBtn}
                          onPress={() => copiarLegendaVoucher(v)}
                        >
                          <Ionicons name="copy-outline" size={14} color={CORES.navy} />
                          <Text style={styles.copyLegendBtnText}>Copiar legenda + #</Text>
                        </TouchableOpacity>
                      </View>
                    </>
                  ) : fp?.status === 'pendente' ? (
                    <>
                      <View style={styles.fotoStatusPend}>
                        <Ionicons name="time-outline" size={16} color="#92400E" />
                        <Text style={styles.fotoStatusPendText}>
                          Foto enviada ({fp.hashtag}) — aguardando aprovação da KEN
                        </Text>
                      </View>
                      <View style={styles.cameraActionsRow}>
                        <TouchableOpacity
                          style={styles.voucherShareBtn}
                          onPress={() => compartilharFotoEnviada(v)}
                        >
                          <Ionicons name="share-social" size={14} color="#FFF" />
                          <Text style={styles.voucherShareBtnText}>Compartilhar foto</Text>
                        </TouchableOpacity>
                        <TouchableOpacity
                          style={styles.copyLegendBtn}
                          onPress={() => copiarLegendaVoucher(v)}
                        >
                          <Ionicons name="copy-outline" size={14} color={CORES.navy} />
                          <Text style={styles.copyLegendBtnText}>Copiar legenda + #</Text>
                        </TouchableOpacity>
                      </View>
                    </>
                  ) : (
                    <>
                      {fp?.status === 'recusada' && fp?.motivo_recusa ? (
                        <Text style={styles.fotoRecusaText}>
                          Foto anterior recusada: {fp.motivo_recusa}
                        </Text>
                      ) : null}
                      <TouchableOpacity
                        style={styles.fotoBtn}
                        onPress={() => abrirModalFotoPremio(v)}
                      >
                        <Ionicons name="camera" size={16} color="#FFF" />
                        <Text style={styles.fotoBtnText}>
                          Postar foto com prêmio ({hashCidade}) • +{ptsFoto} pts
                        </Text>
                      </TouchableOpacity>
                    </>
                  )}
                </View>
              </View>
            );
          })}
        </>
      )}

      {/* Pesquisas de Perfil & Quizzes Culturais dinâmicos cadastrados pela KEN */}
      {formulariosAtivos.length > 0 ? (
        <View style={{ marginTop: 10 }}>
          <Text style={styles.sectionTitle}>Pesquisas & Quizzes Culturais</Text>
          {formulariosAtivos.map((f) => (
            <View key={f.id} style={styles.quizCard}>
              <Text style={styles.quizTag}>
                {f.tipo === 'quiz'
                  ? `QUIZ CULTURAL • +${f.pontuacao} PTS PELA PARTICIPAÇÃO`
                  : `PESQUISA ANÔNIMA (LGPD) • +${f.pontuacao} PTS`}
              </Text>
              <Text style={styles.quizQuestion}>{f.titulo}</Text>
              {f.descricao ? (
                <Text style={{ fontSize: 12, color: CORES.muted, marginTop: 4 }}>{f.descricao}</Text>
              ) : null}
              {f.ja_respondido ? (
                <Text style={styles.quizDone}>
                  ✓ Já respondido!{f.tipo === 'quiz' && f.acertos !== null ? ` (${f.acertos}/${f.total_perguntas} acertos)` : ''} Pontos no Extrato.
                </Text>
              ) : (
                <TouchableOpacity
                  style={[styles.fotoBtn, { marginTop: 10, backgroundColor: f.tipo === 'quiz' ? CORES.blue : CORES.navy }]}
                  onPress={() => setFormularioAberto(f)}
                >
                  <Ionicons name={f.tipo === 'quiz' ? 'help-circle' : 'clipboard'} size={16} color="#FFF" />
                  <Text style={styles.fotoBtnText}>
                    Responder ({f.total_perguntas} pergunta{f.total_perguntas === 1 ? '' : 's'}) • +{f.pontuacao} pts
                  </Text>
                </TouchableOpacity>
              )}
            </View>
          ))}
        </View>
      ) : (
        <View style={styles.quizCard}>
          <Text style={styles.quizTag}>QUIZ CULTURAL • PONTUA PELA PARTICIPAÇÃO</Text>
          <Text style={styles.quizQuestion}>
            Qual linguagem artística você mais gosta de descobrir andando pela cidade?
          </Text>
          {quizRespondido ? (
            <Text style={styles.quizDone}>✓ Quiz respondido nesta sessão! Confira os pontos no seu Extrato.</Text>
          ) : (
            <View style={styles.quizOpts}>
              {['Literatura & Poesia', 'Artes Visuais', 'Música & Dança', 'Teatro & Fotografia'].map((op) => (
                <TouchableOpacity key={op} style={styles.quizBtn} onPress={() => responderQuiz(op)}>
                  <Text style={styles.quizBtnText}>{op}</Text>
                </TouchableOpacity>
              ))}
            </View>
          )}
        </View>
      )}

      <FormularioModal
        formulario={formularioAberto}
        onClose={() => setFormularioAberto(null)}
        onConcluido={(pts) => {
          if (pts > 0) setMsg(`+${pts} pontos creditados no seu Extrato!`);
          onPontosAtualizados();
          carregar();
        }}
      />

      {/* Modal Foto com o Prêmio (Câmera + Carimbo Galo/#artdoor/Link + Travas LGPD) */}
      <Modal visible={Boolean(fotoModalResgate)} transparent animationType="slide">
        <View style={styles.modalOverlay}>
          <ScrollView contentContainerStyle={styles.fotoModalScroll}>
            <View style={styles.fotoModalBox}>
              <View style={styles.fotoModalHeader}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.fotoModalTitle}>Foto com seu Prêmio (v1.4)</Text>
                  <Text style={styles.fotoModalSub}>
                    {fotoModalResgate?.premio_nome} • +{dados?.pontos_foto_premio ?? 30} pts após aprovação
                  </Text>
                </View>
                <TouchableOpacity onPress={() => !enviandoFoto && setFotoModalResgate(null)}>
                  <Ionicons name="close-circle" size={28} color={CORES.muted} />
                </TouchableOpacity>
              </View>

              {!fotoEnviadaOk && (
                <>
                  <Text style={styles.fotoHelpText}>
                    Ao tirar ou escolher a foto, o App aplica automaticamente o{' '}
                    <Text style={{ fontWeight: '800', color: CORES.navy }}>galo Artdoor</Text>, a hashtag{' '}
                    <Text style={{ fontWeight: '800', color: CORES.coral }}>
                      {dados?.hashtag_cidade || '#artdoorsalvador'}
                    </Text>{' '}
                    e seu link rastreável. Você pode fotografar apenas o prêmio (sem mostrar o rosto), se preferir.
                  </Text>

                  <View style={styles.cameraActionsRow}>
                    <TouchableOpacity
                      style={styles.cameraBtnPrimary}
                      disabled={processandoFoto || enviandoFoto}
                      onPress={() => capturarOuEscolherFoto(true)}
                    >
                      <Ionicons name="camera" size={18} color="#FFF" />
                      <Text style={styles.cameraBtnPrimaryText}>Tirar Foto</Text>
                    </TouchableOpacity>

                    <TouchableOpacity
                      style={styles.cameraBtnSecondary}
                      disabled={processandoFoto || enviandoFoto}
                      onPress={() => capturarOuEscolherFoto(false)}
                    >
                      <Ionicons name="images-outline" size={18} color={CORES.navy} />
                      <Text style={styles.cameraBtnSecondaryText}>Galeria</Text>
                    </TouchableOpacity>
                  </View>
                </>
              )}

              {fotoMsg ? (
                <View style={styles.okBox}>
                  <Text style={styles.okText}>{fotoMsg}</Text>
                </View>
              ) : null}
              {fotoErro ? (
                <View style={styles.errBox}>
                  <Text style={styles.errText}>{fotoErro}</Text>
                </View>
              ) : null}

              {processandoFoto ? (
                <View style={styles.fotoLoadingBox}>
                  <ActivityIndicator color={CORES.coral} />
                  <Text style={styles.fotoLoadingText}>Aplicando carimbo do galo + hashtag + link...</Text>
                </View>
              ) : fotoPreviewUrl ? (
                <View style={styles.fotoPreviewWrap}>
                  <Image source={{ uri: fotoPreviewUrl }} style={styles.fotoPreviewImg} resizeMode="contain" />
                  <TouchableOpacity style={styles.shareStampedBtn} onPress={compartilharFotoCarimbada}>
                    <Ionicons name="share-social" size={16} color="#FFF" />
                    <Text style={styles.shareStampedBtnText}>Compartilhar / Salvar na Galeria</Text>
                  </TouchableOpacity>
                  <View style={styles.cameraActionsRow}>
                    <TouchableOpacity style={styles.copyLegendBtn} onPress={copiarLegendaFoto}>
                      <Ionicons name="copy-outline" size={14} color={CORES.navy} />
                      <Text style={styles.copyLegendBtnText}>Copiar legenda + #</Text>
                    </TouchableOpacity>
                    <TouchableOpacity style={styles.copyLegendBtn} onPress={baixarFotoCarimbada}>
                      <Ionicons name="download-outline" size={14} color={CORES.navy} />
                      <Text style={styles.copyLegendBtnText}>Baixar JPG</Text>
                    </TouchableOpacity>
                  </View>
                </View>
              ) : null}

              {/* Travas LGPD separadas (ocultas após o envio para deixar o compartilhamento em destaque na tela!) */}
              {!fotoEnviadaOk && (
                <View style={styles.lgpdBox}>
                  <Text style={styles.lgpdTitle}>PROTEÇÃO DE DADOS E IMAGEM (LGPD)</Text>

                  <TouchableOpacity
                    style={styles.checkRow}
                    onPress={() => setDeclarouMaioridade((v) => !v)}
                    activeOpacity={0.75}
                  >
                    <Ionicons
                      name={declarouMaioridade ? 'checkbox' : 'square-outline'}
                      size={22}
                      color={declarouMaioridade ? CORES.coral : CORES.muted}
                    />
                    <Text style={styles.checkText}>
                      <Text style={{ fontWeight: '800' }}>(Obrigatório)</Text> Declaro ser maior de 18 anos (ou enviar
                      imagem apenas do prêmio, sem expor rosto de menores de idade ou terceiros sem autorização).
                    </Text>
                  </TouchableOpacity>

                  <TouchableOpacity
                    style={styles.checkRow}
                    onPress={() => setAutorizouRepost((v) => !v)}
                    activeOpacity={0.75}
                  >
                    <Ionicons
                      name={autorizouRepost ? 'checkbox' : 'square-outline'}
                      size={22}
                      color={autorizouRepost ? CORES.blue : CORES.muted}
                    />
                    <Text style={styles.checkText}>
                      <Text style={{ fontWeight: '800' }}>(Opcional)</Text> Autorizo a KEN/Artdoor a repostar esta foto
                      nos canais oficiais do Artdoor, sem ônus, podendo revogar a qualquer momento. Se não marcar, a
                      imagem é usada apenas para validar os pontos e descartada em até 30 dias.
                    </Text>
                  </TouchableOpacity>
                </View>
              )}

              {fotoEnviadaOk ? (
                <TouchableOpacity
                  style={styles.modalBtn}
                  onPress={() => setFotoModalResgate(null)}
                >
                  <Text style={styles.modalBtnText}>Concluir e fechar</Text>
                </TouchableOpacity>
              ) : (
                <TouchableOpacity
                  disabled={enviandoFoto || !fotoBlob || !declarouMaioridade}
                  style={[
                    styles.submitFotoBtn,
                    (enviandoFoto || !fotoBlob || !declarouMaioridade) && styles.resgatarBtnDisabled,
                  ]}
                  onPress={enviarFotoParaAprovacao}
                >
                  {enviandoFoto ? (
                    <ActivityIndicator color="#FFF" size="small" />
                  ) : (
                    <Text style={styles.submitFotoBtnText}>
                      Enviar p/ Aprovação (+{dados?.pontos_foto_premio ?? 30} pts)
                    </Text>
                  )}
                </TouchableOpacity>
              )}
            </View>
          </ScrollView>
        </View>
      </Modal>

      {/* Modal de confirmação imediata com o código do Voucher */}
      <Modal visible={Boolean(voucherModal)} transparent animationType="fade">
        <View style={styles.modalOverlay}>
          <View style={styles.modalBox}>
            <Ionicons name="checkmark-circle" size={44} color={CORES.success} />
            <Text style={styles.modalTitle}>Recompensa Resgatada!</Text>
            <Text style={styles.modalSub}>{voucherModal?.premio_nome}</Text>
            <View style={styles.voucherHero}>
              <Text style={styles.voucherHeroLabel}>APRESENTE ESTE CÓDIGO NA BILHETERIA</Text>
              <Text style={styles.voucherHeroCode}>{voucherModal?.codigo_voucher}</Text>
            </View>
            <Text style={styles.modalInfo}>
              Foram debitados <Text style={{ fontWeight: '800', color: CORES.navy }}>{voucherModal?.pontos_trocados} pts</Text> do
              seu saldo. Você continua com{' '}
              <Text style={{ fontWeight: '800', color: CORES.navy }}>{voucherModal?.saldo_restante} pts</Text> na carteira!
            </Text>
            <TouchableOpacity style={styles.modalBtn} onPress={() => setVoucherModal(null)}>
              <Text style={styles.modalBtnText}>Fechar</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>
    </ScrollView>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: CORES.bg },
  scroll: { padding: 16, paddingBottom: 32 },
  scoreHero: { backgroundColor: CORES.navy, borderRadius: 20, padding: 18, marginBottom: 14 },
  heroTag: { color: CORES.yellow, fontSize: 10, fontWeight: '800', letterSpacing: 0.8, textAlign: 'center' },
  placarRow: { flexDirection: 'row', alignItems: 'center', marginTop: 14 },
  placarCol: { flex: 1, alignItems: 'center' },
  placarDiv: { width: 1, height: 64, backgroundColor: 'rgba(255,255,255,0.18)' },
  placarLabel: { color: '#CBD5E1', fontSize: 11, fontWeight: '700', marginTop: 6, textAlign: 'center' },
  placarNum: { color: '#FFF', fontSize: 28, fontWeight: '900', marginTop: 2 },
  placarUnit: { color: '#94A3B8', fontSize: 11 },
  dropBanner: {
    marginTop: 14,
    backgroundColor: 'rgba(255,255,255,0.1)',
    borderRadius: 10,
    paddingVertical: 8,
    paddingHorizontal: 10,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  dropBannerText: { color: '#F8FAFC', fontSize: 10, fontWeight: '800', letterSpacing: 0.3 },
  collectorNotice: { flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 12, backgroundColor: 'rgba(255,255,255,0.1)', padding: 12, borderRadius: 12 },
  collectorText: { flex: 1, color: '#FFF', fontSize: 12 },
  okBox: { backgroundColor: '#DCFCE7', borderWidth: 1, borderColor: '#86EFAC', padding: 12, borderRadius: 12, marginBottom: 12 },
  okText: { color: '#166534', fontSize: 12, fontWeight: '700' },
  errBox: { backgroundColor: '#FEF2F2', borderWidth: 1, borderColor: '#FECACA', padding: 12, borderRadius: 12, marginBottom: 12 },
  errText: { color: CORES.coral, fontSize: 12, fontWeight: '700' },
  sectionTitle: { fontSize: 14, fontWeight: '800', color: CORES.navy, marginBottom: 10, marginTop: 6 },
  emptyBox: { backgroundColor: '#FFF', borderRadius: 14, padding: 16, alignItems: 'center' },
  emptyText: { color: CORES.muted, fontSize: 12 },
  premioCard: {
    backgroundColor: '#FFF',
    borderRadius: 16,
    padding: 14,
    marginBottom: 10,
    borderWidth: 1,
    borderColor: CORES.border,
  },
  premioHeader: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  premioNome: { fontSize: 14, fontWeight: '800', color: CORES.navy },
  premioMeta: { fontSize: 11, color: CORES.muted, marginTop: 2 },
  precoPill: { backgroundColor: '#EFF6FF', borderWidth: 1, borderColor: '#BFDBFE', paddingHorizontal: 10, paddingVertical: 5, borderRadius: 10 },
  precoPillText: { color: CORES.blue, fontSize: 12, fontWeight: '900' },
  premioDesc: { fontSize: 12, color: CORES.text, marginTop: 8 },
  premioFooter: { marginTop: 12, paddingTop: 10, borderTopWidth: 1, borderTopColor: '#F1F5F9', gap: 8 },
  estoqueRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  estoqueText: { fontSize: 11, color: '#047857', fontWeight: '700' },
  resgatarBtn: { backgroundColor: CORES.coral, paddingVertical: 10, borderRadius: 10, alignItems: 'center' },
  resgatarBtnDisabled: { backgroundColor: '#94A3B8' },
  resgatarBtnText: { color: '#FFF', fontWeight: '800', fontSize: 13 },

  modalOverlay: { flex: 1, backgroundColor: 'rgba(15,23,42,0.7)', justifyContent: 'center', alignItems: 'center', padding: 20 },
  modalBox: { width: '100%', maxWidth: 360, backgroundColor: '#FFF', borderRadius: 24, padding: 22, alignItems: 'center' },
  modalTitle: { fontSize: 18, fontWeight: '900', color: CORES.navy, marginTop: 8 },
  modalSub: { fontSize: 13, fontWeight: '700', color: CORES.muted, textAlign: 'center', marginTop: 2 },
  voucherHero: { width: '100%', backgroundColor: '#FFFBEB', borderWidth: 1.5, borderColor: '#FCD34D', borderRadius: 14, padding: 14, alignItems: 'center', marginTop: 14 },
  voucherHeroLabel: { fontSize: 10, fontWeight: '800', color: '#92400E', letterSpacing: 0.6 },
  voucherHeroCode: { fontSize: 24, fontWeight: '900', color: CORES.navy, letterSpacing: 2, marginTop: 4 },
  modalInfo: { fontSize: 12, color: CORES.muted, textAlign: 'center', marginTop: 12, lineHeight: 18 },
  modalBtn: { width: '100%', backgroundColor: CORES.navy, paddingVertical: 12, borderRadius: 12, alignItems: 'center', marginTop: 16 },
  modalBtnText: { color: '#FFF', fontWeight: '800', fontSize: 14 },

  voucherCardWrap: {
    backgroundColor: '#FFFBEB',
    borderWidth: 1.5,
    borderColor: '#FCD34D',
    borderRadius: 14,
    padding: 14,
    marginBottom: 10,
    gap: 10,
  },
  voucherCardTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 8,
  },
  voucherPhotoRow: {
    borderTopWidth: 1,
    borderTopColor: '#FDE68A',
    paddingTop: 10,
    gap: 6,
  },
  fotoBtn: {
    backgroundColor: CORES.navy,
    paddingVertical: 9,
    paddingHorizontal: 12,
    borderRadius: 10,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  fotoBtnText: { color: '#FFF', fontSize: 12, fontWeight: '800' },
  voucherShareBtn: {
    flex: 1,
    backgroundColor: CORES.blue,
    paddingVertical: 8,
    paddingHorizontal: 10,
    borderRadius: 9,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
  },
  voucherShareBtnText: { color: '#FFF', fontSize: 11, fontWeight: '800' },
  fotoStatusOk: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#DCFCE7',
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderRadius: 9,
  },
  fotoStatusOkText: { color: '#166534', fontSize: 11, fontWeight: '700', flex: 1 },
  fotoStatusPend: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#FEF3C7',
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderRadius: 9,
  },
  fotoStatusPendText: { color: '#92400E', fontSize: 11, fontWeight: '700', flex: 1 },
  fotoRecusaText: { color: CORES.coral, fontSize: 11, fontWeight: '700' },

  fotoModalScroll: { flexGrow: 1, justifyContent: 'center', padding: 14, width: '100%' },
  fotoModalBox: {
    width: '100%',
    maxWidth: 420,
    alignSelf: 'center',
    backgroundColor: '#FFF',
    borderRadius: 22,
    padding: 18,
    gap: 12,
  },
  fotoModalHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 },
  fotoModalTitle: { fontSize: 17, fontWeight: '900', color: CORES.navy },
  fotoModalSub: { fontSize: 12, color: CORES.muted, marginTop: 2 },
  fotoHelpText: { fontSize: 12, color: CORES.muted, lineHeight: 18 },
  cameraActionsRow: { flexDirection: 'row', gap: 10 },
  cameraBtnPrimary: {
    flex: 1,
    backgroundColor: CORES.coral,
    paddingVertical: 11,
    borderRadius: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  cameraBtnPrimaryText: { color: '#FFF', fontWeight: '800', fontSize: 13 },
  cameraBtnSecondary: {
    flex: 1,
    backgroundColor: '#F1F5F9',
    borderWidth: 1,
    borderColor: '#CBD5E1',
    paddingVertical: 11,
    borderRadius: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  cameraBtnSecondaryText: { color: CORES.navy, fontWeight: '800', fontSize: 13 },
  fotoLoadingBox: { alignItems: 'center', paddingVertical: 18, gap: 8 },
  fotoLoadingText: { fontSize: 12, color: CORES.muted, fontWeight: '600' },
  fotoPreviewWrap: { gap: 8, alignItems: 'center' },
  fotoPreviewImg: {
    width: '100%',
    height: 260,
    borderRadius: 14,
    backgroundColor: '#0F172A',
  },
  shareStampedBtn: {
    width: '100%',
    backgroundColor: CORES.blue,
    paddingVertical: 11,
    borderRadius: 10,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  shareStampedBtnText: { color: '#FFF', fontSize: 12, fontWeight: '800' },
  copyLegendBtn: {
    flex: 1,
    backgroundColor: '#F1F5F9',
    borderWidth: 1,
    borderColor: '#CBD5E1',
    paddingVertical: 8,
    borderRadius: 9,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
  },
  copyLegendBtnText: { color: CORES.navy, fontSize: 11, fontWeight: '700' },
  lgpdBox: {
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 12,
    padding: 12,
    gap: 10,
  },
  lgpdTitle: { fontSize: 10, fontWeight: '800', color: CORES.navy, letterSpacing: 0.7 },
  checkRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 8 },
  checkText: { flex: 1, fontSize: 11, color: CORES.text, lineHeight: 16 },
  submitFotoBtn: {
    width: '100%',
    backgroundColor: CORES.success,
    paddingVertical: 13,
    borderRadius: 12,
    alignItems: 'center',
  },
  submitFotoBtnText: { color: '#FFF', fontWeight: '900', fontSize: 13 },

  voucherCode: { fontSize: 16, fontWeight: '900', color: CORES.navy, letterSpacing: 1 },
  voucherTitle: { fontSize: 13, fontWeight: '700', color: CORES.text, marginTop: 2 },
  voucherSub: { fontSize: 11, color: CORES.muted, marginTop: 2 },
  voucherBadge: { backgroundColor: CORES.success, paddingHorizontal: 10, paddingVertical: 4, borderRadius: 10 },
  voucherBadgeText: { color: '#FFF', fontSize: 10, fontWeight: '800' },

  quizCard: {
    backgroundColor: '#FFF',
    borderRadius: 16,
    padding: 16,
    marginTop: 10,
    borderWidth: 1,
    borderColor: CORES.border,
  },
  quizTag: { fontSize: 10, fontWeight: '800', color: CORES.blue, letterSpacing: 0.8 },
  quizQuestion: { fontSize: 14, fontWeight: '700', color: CORES.navy, marginTop: 6 },
  quizDone: { fontSize: 12, fontWeight: '700', color: CORES.success, marginTop: 10 },
  quizOpts: { marginTop: 10, gap: 8 },
  quizBtn: { backgroundColor: '#F1F5F9', paddingVertical: 10, paddingHorizontal: 12, borderRadius: 10 },
  quizBtnText: { fontSize: 13, fontWeight: '700', color: CORES.navy },
});
