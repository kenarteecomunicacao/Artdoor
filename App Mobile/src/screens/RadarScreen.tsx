import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Modal,
  Platform,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import * as Location from 'expo-location';
import { Ionicons } from '@expo/vector-icons';
import { apiMobile } from '../api';
import { playAlertSound, triggerLocalNotification, unlockAudio } from '../notifications';
import { CORES } from '../theme';
import { FlipCard3D } from '../components/FlipCard3D';
import { RadarMap } from '../components/RadarMap';
import { FormularioModal, type FormularioInterativoMobile } from '../components/FormularioModal';

const LOCAIS_SALVADOR = [
  { nome: 'Farol da Barra', lat: -13.0103, lng: -38.5329 },
  { nome: 'Pelourinho', lat: -12.9714, lng: -38.5108 },
  { nome: 'Dique / Fonte Nova', lat: -12.9812, lng: -38.5048 },
  { nome: 'Shopping Barra', lat: -13.0058, lng: -38.5236 },
];

interface RadarScreenProps {
  onColetaFeita: () => void;
}

export const RadarScreen: React.FC<RadarScreenProps> = ({ onColetaFeita }) => {
  const [coords, setCoords] = useState({ lat: -13.0103, lng: -38.5329, origem: 'Farol da Barra (Simulação)' });
  const [modoTeste, setModoTeste] = useState(true);
  const [dados, setDados] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [coletandoId, setColetandoId] = useState<number | null>(null);
  const [feedback, setFeedback] = useState('');
  const [alertaProximo, setAlertaProximo] = useState<any>(null);
  const [cartaRecemColetada, setCartaRecemColetada] = useState<any>(null);
  const [formularioPontoAberto, setFormularioPontoAberto] = useState<FormularioInterativoMobile | null>(null);
  const [gpsAtivo, setGpsAtivo] = useState(false);
  const notificadosRef = useRef<Set<number>>(new Set());
  const watchSubRef = useRef<Location.LocationSubscription | null>(null);
  const webWatchIdRef = useRef<number | null>(null);

  const pararGps = useCallback(() => {
    watchSubRef.current?.remove();
    watchSubRef.current = null;
    if (webWatchIdRef.current !== null && typeof navigator !== 'undefined' && navigator.geolocation) {
      navigator.geolocation.clearWatch(webWatchIdRef.current);
      webWatchIdRef.current = null;
    }
  }, []);

  useEffect(() => {
    return () => {
      pararGps();
    };
  }, [pararGps]);

  const carregarRadar = useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiMobile(`/api/mobile/radar?lat=${coords.lat}&lng=${coords.lng}&limite=20`);
      setDados(res);

      // Alerta automático Visual + Sonoro "Obras Próximas" respeitando preferências do usuário
      const prefs = {
        notificacoes_ativas: true,
        sons_ativos: true,
        obras_proximas: true,
        autores_completos: false,
        ...(res?.notif_prefs || {}),
      };
      if (prefs.notificacoes_ativas && prefs.obras_proximas && Array.isArray(res?.pontos)) {
        const candidato = res.pontos.find((p: any) => {
          if (!p.dentro_do_raio) return false;
          if (p.em_cooldown && !modoTeste) return false;
          if (!prefs.autores_completos && p.artista && p.artista.coletadas >= 5) return false;
          return true;
        });
        if (candidato) {
          setAlertaProximo(candidato);
          if (!notificadosRef.current.has(candidato.id)) {
            notificadosRef.current.add(candidato.id);
            triggerLocalNotification(
              `Obra próxima no Artdoor!`,
              `${candidato.artista?.nome_artistico || 'Nova obra'} está a ${candidato.distancia_metros}m (${candidato.descricao}).`,
              {
                notificacoesAtivas: prefs.notificacoes_ativas,
                sonsAtivos: prefs.sons_ativos,
                tipoSom: 'obra_proxima',
              }
            );
          }
        } else {
          setAlertaProximo(null);
        }
      } else {
        setAlertaProximo(null);
      }
    } catch (e: any) {
      setFeedback(e.message);
    } finally {
      setLoading(false);
    }
  }, [coords.lat, coords.lng, modoTeste]);

  useEffect(() => {
    carregarRadar();
  }, [carregarRadar]);

  async function usarGpsReal() {
    unlockAudio();
    pararGps();
    setFeedback('');

    // No navegador do celular (iPhone Safari / Android Chrome), usa a API nativa de alta precisão do navegador
    if (Platform.OS === 'web' && typeof navigator !== 'undefined' && navigator.geolocation) {
      navigator.geolocation.getCurrentPosition(
        (pos) => {
          setModoTeste(false);
          setGpsAtivo(true);
          setCoords({
            lat: pos.coords.latitude,
            lng: pos.coords.longitude,
            origem: 'GPS Ao Vivo (rastreando na rua)',
          });
          webWatchIdRef.current = navigator.geolocation.watchPosition(
            (loc) => {
              setCoords({
                lat: loc.coords.latitude,
                lng: loc.coords.longitude,
                origem: 'GPS Ao Vivo (rastreando na rua)',
              });
            },
            () => {},
            { enableHighAccuracy: true, maximumAge: 3000, timeout: 15000 }
          );
        },
        (err) => {
          setGpsAtivo(false);
          if (err.code === 1) {
            setFeedback('Permissão de GPS negada no navegador. Libere a Localização para este site nas configurações do celular.');
          } else {
            setFeedback('Sinal de GPS indisponível no momento. Tente em local aberto.');
          }
        },
        { enableHighAccuracy: true, timeout: 15000 }
      );
      return;
    }

    try {
      const { status } = await Location.requestForegroundPermissionsAsync();
      if (status !== 'granted') {
        setFeedback('Permissão de GPS negada. Ative a localização nas configurações do celular para testar na rua.');
        return;
      }
      const pos = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.High });
      setModoTeste(false);
      setGpsAtivo(true);
      setCoords({
        lat: pos.coords.latitude,
        lng: pos.coords.longitude,
        origem: 'GPS Ao Vivo (rastreando na rua)',
      });

      watchSubRef.current = await Location.watchPositionAsync(
        { accuracy: Location.Accuracy.High, distanceInterval: 10, timeInterval: 5000 },
        (loc) => {
          setCoords({
            lat: loc.coords.latitude,
            lng: loc.coords.longitude,
            origem: 'GPS Ao Vivo (rastreando na rua)',
          });
        }
      );
    } catch {
      setGpsAtivo(false);
      setFeedback('Não foi possível obter o GPS agora. Verifique se o GPS está ligado.');
    }
  }

  async function coletar(ponto: any) {
    unlockAudio();
    setFeedback('');
    setColetandoId(ponto.id);
    try {
      const res = await apiMobile('/api/mobile/coletar', {
        method: 'POST',
        body: JSON.stringify({
          ponto_id: ponto.id,
          latitude: coords.lat,
          longitude: coords.lng,
          modo_teste: modoTeste,
        }),
      });
      if (res.ja_completo) {
        setFeedback(res.mensagem);
      } else {
        const prefs = dados?.notif_prefs || { notificacoes_ativas: true, sons_ativos: true };
        if (prefs.notificacoes_ativas !== false && prefs.sons_ativos !== false) {
          playAlertSound('coleta');
        }
        setCartaRecemColetada(res);
        onColetaFeita();
      }
      await carregarRadar();
    } catch (e: any) {
      setFeedback(e.message);
    } finally {
      setColetandoId(null);
    }
  }

  return (
    <View style={styles.container}>
      <ScrollView
        contentContainerStyle={styles.scroll}
        refreshControl={<RefreshControl refreshing={loading} onRefresh={carregarRadar} />}
      >
        {/* Banner da Mostra e Localização */}
        <View style={styles.hero}>
          <View style={styles.heroTop}>
            <View style={{ flex: 1 }}>
              <Text style={styles.heroTag}>RADAR ARTDOOR • POSTGIS</Text>
              <Text style={styles.heroTitle}>{dados?.mostra?.codigo || 'Salvador — Mostra Ativa'}</Text>
              <Text style={styles.heroSub}>
                {dados?.rodada ? `Rodada ${dados.rodada.codigo}` : 'Carregando rodada...'} • Cooldown: {dados?.cooldown_horas ?? 3}h
              </Text>
            </View>
          </View>

          <TouchableOpacity
            style={[styles.gpsBtnFull, gpsAtivo && { backgroundColor: '#10B981' }]}
            onPress={usarGpsReal}
          >
            <Ionicons name="navigate" size={16} color="#FFF" />
            <Text style={styles.gpsBtnText}>
              {gpsAtivo ? 'GPS Ao Vivo Ativo (Rastreando na Rua)' : 'Ativar GPS Real (Testar na Rua)'}
            </Text>
          </TouchableOpacity>

          <Text style={styles.locLabel}>
            Posição atual: <Text style={{ fontWeight: '800', color: '#FFF' }}>{coords.origem}</Text>
          </Text>

          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginTop: 10 }}>
            <View style={styles.chipsRow}>
              {LOCAIS_SALVADOR.map((loc) => (
                <TouchableOpacity
                  key={loc.nome}
                  onPress={() => {
                    pararGps();
                    setGpsAtivo(false);
                    setModoTeste(true);
                    setCoords({ lat: loc.lat, lng: loc.lng, origem: `${loc.nome} (Simulação)` });
                  }}
                  style={[
                    styles.chip,
                    coords.origem.startsWith(loc.nome) && styles.chipActive,
                  ]}
                >
                  <Ionicons name="location-outline" size={12} color={coords.origem.startsWith(loc.nome) ? CORES.navy : '#E2E8F0'} />
                  <Text
                    style={[
                      styles.chipText,
                      coords.origem.startsWith(loc.nome) && styles.chipTextActive,
                    ]}
                  >
                    {loc.nome}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>
          </ScrollView>
        </View>

        {/* Alerta automático Push/Local de Obra Próxima */}
        {alertaProximo && (
          <View style={styles.pushBanner}>
            <View style={styles.pushIconWrap}>
              <Ionicons name="notifications" size={18} color="#FFF" />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.pushTitle}>Obra próxima detectada!</Text>
              <Text style={styles.pushText} numberOfLines={2}>
                {alertaProximo.artista?.nome_artistico || 'Artista'} está a {alertaProximo.distancia_metros}m ({alertaProximo.descricao}).
              </Text>
            </View>
            <TouchableOpacity style={styles.pushAction} onPress={() => coletar(alertaProximo)}>
              <Text style={styles.pushActionText}>Coletar</Text>
            </TouchableOpacity>
            <TouchableOpacity onPress={() => setAlertaProximo(null)} style={{ padding: 2 }}>
              <Ionicons name="close" size={16} color="#92400E" />
            </TouchableOpacity>
          </View>
        )}

        {feedback ? (
          <View style={styles.alertBox}>
            <Ionicons name="information-circle-outline" size={18} color={CORES.navy} />
            <Text style={styles.alertText}>{feedback}</Text>
          </View>
        ) : null}

        {/* Mapa Interativo com posição do jogador e círculos de raio */}
        {dados?.pontos && (
          <RadarMap userLat={coords.lat} userLng={coords.lng} pontos={dados.pontos} />
        )}

        {/* Lista dos 20 pontos reais mais próximos do Supabase PostGIS */}
        <Text style={styles.sectionTitle}>
          Pontos de Arte mais próximos ({dados?.pontos?.length ?? 0})
        </Text>

        {loading && !dados ? (
          <ActivityIndicator size="large" color={CORES.coral} style={{ marginTop: 30 }} />
        ) : (
          (dados?.pontos || []).map((p: any) => {
            const podeColetar = modoTeste || (p.dentro_do_raio && !p.em_cooldown);
            return (
              <View key={p.id} style={styles.pontoCard}>
                <View style={styles.pontoHeader}>
                  <View style={{ flex: 1 }}>
                    <View style={styles.pontoTitleRow}>
                      <Ionicons name="location" size={16} color={CORES.coral} />
                      <Text style={styles.pontoNome}>{p.descricao}</Text>
                    </View>
                    <Text style={styles.pontoCat}>
                      {p.categoria} • Grupo {p.grupo_nome}
                    </Text>
                  </View>
                  <View style={[styles.distPill, p.dentro_do_raio && styles.distPillNear]}>
                    <Text style={[styles.distText, p.dentro_do_raio && styles.distTextNear]}>
                      {p.distancia_metros} m
                    </Text>
                  </View>
                </View>

                {p.artista && (
                  <View style={styles.artistaBox}>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.artistaNome}>
                        {p.artista.nome_artistico}{' '}
                        <Text style={styles.langTag}>[{p.artista.linguagem_sigla}]</Text>
                      </Text>
                      <Text style={styles.progressoText}>
                        Álbum: {p.artista.coletadas}/5 obras • Verso: {p.anuncio?.titulo}
                      </Text>
                    </View>
                    <TouchableOpacity
                      disabled={!podeColetar || coletandoId === p.id}
                      onPress={() => coletar(p)}
                      style={[
                        styles.collectBtn,
                        !podeColetar && styles.collectBtnDisabled,
                      ]}
                    >
                      {coletandoId === p.id ? (
                        <ActivityIndicator color="#FFF" size="small" />
                      ) : (
                        <Text style={styles.collectBtnText}>
                          {p.em_cooldown && !modoTeste
                            ? `${p.cooldown_restante_min}m`
                            : p.artista.coletadas >= 5
                            ? 'Completo ✓'
                            : 'Coletar'}
                        </Text>
                      )}
                    </TouchableOpacity>
                  </View>
                )}
              </View>
            );
          })
        )}
      </ScrollView>

      {/* Modal de Celebração com a Carta Dupla Face 3D */}
      <Modal visible={Boolean(cartaRecemColetada)} animationType="slide" transparent>
        <View style={styles.modalOverlay}>
          <View style={styles.modalSheet}>
            <View style={styles.modalTop}>
              <Text style={styles.modalCongrats}>Obra adicionada ao álbum!</Text>
              <TouchableOpacity onPress={() => setCartaRecemColetada(null)}>
                <Ionicons name="close-circle" size={28} color={CORES.muted} />
              </TouchableOpacity>
            </View>

            {cartaRecemColetada && (
              <>
                <Text style={styles.modalPts}>
                  +{cartaRecemColetada.pontos_ganhos} pontos creditados no seu Extrato!
                </Text>

                {cartaRecemColetada.obra_bonus_desbloqueada && (
                  <View style={styles.bonusBanner}>
                    <Ionicons name="sparkles" size={16} color="#78350F" />
                    <Text style={styles.bonusBannerText}>
                      PARABÉNS! Você completou as 4 obras e desbloqueou a Obra Bônus "
                      {cartaRecemColetada.obra_bonus_desbloqueada.titulo}"!
                    </Text>
                  </View>
                )}

                <View style={{ marginVertical: 12 }}>
                  <FlipCard3D
                    obraId={cartaRecemColetada.obra.id}
                    tituloObra={cartaRecemColetada.obra.titulo}
                    nomeArtista={cartaRecemColetada.artista.nome_artistico}
                    tipoMidia={cartaRecemColetada.obra.tipo_midia}
                    arquivoUrl={cartaRecemColetada.obra.arquivo_url}
                    pontoBairro={cartaRecemColetada.ponto?.bairro}
                    pontoDescricao={cartaRecemColetada.ponto.descricao}
                    anuncioTitulo={cartaRecemColetada.anuncio.titulo}
                    anuncioTipo={cartaRecemColetada.anuncio.tipo}
                    anuncioCta={cartaRecemColetada.anuncio.cta_url}
                  />
                </View>

                {cartaRecemColetada.formulario_ponto && (
                  <TouchableOpacity
                    style={styles.surveyInviteBtn}
                    onPress={() => {
                      const form = {
                        ...cartaRecemColetada.formulario_ponto,
                        ponto_id: cartaRecemColetada.ponto?.id || cartaRecemColetada.formulario_ponto.ponto_id,
                        ponto_bairro: cartaRecemColetada.ponto?.bairro || '',
                      };
                      setCartaRecemColetada(null);
                      setFormularioPontoAberto(form);
                    }}
                  >
                    <Ionicons
                      name={cartaRecemColetada.formulario_ponto.tipo === 'quiz' ? 'help-circle' : 'clipboard'}
                      size={18}
                      color="#FFF"
                    />
                    <View style={{ flex: 1 }}>
                      <Text style={styles.surveyInviteTitle}>
                        {cartaRecemColetada.formulario_ponto.tipo === 'quiz'
                          ? `Quiz Cultural disponível • +${cartaRecemColetada.formulario_ponto.pontuacao} pts`
                          : `Pesquisa rápida deste local • +${cartaRecemColetada.formulario_ponto.pontuacao} pts`}
                      </Text>
                      <Text style={styles.surveyInviteSub} numberOfLines={1}>
                        {cartaRecemColetada.formulario_ponto.titulo} (anônimo • voluntário)
                      </Text>
                    </View>
                    <Ionicons name="chevron-forward" size={16} color="#FFF" />
                  </TouchableOpacity>
                )}

                <TouchableOpacity
                  style={styles.modalCloseBtn}
                  onPress={() => setCartaRecemColetada(null)}
                >
                  <Text style={styles.modalCloseText}>Continuar explorando</Text>
                </TouchableOpacity>
              </>
            )}
          </View>
        </View>
      </Modal>

      {/* Modal de Pesquisa de Perfil Geolocalizada / Quiz disparado pelo Ponto de Arte */}
      <FormularioModal
        formulario={formularioPontoAberto}
        onClose={() => setFormularioPontoAberto(null)}
        onConcluido={(pts) => {
          if (pts > 0) setFeedback(`Obrigado! +${pts} pontos creditados no seu Extrato.`);
          onColetaFeita();
        }}
      />
    </View>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: CORES.bg },
  scroll: { padding: 16, paddingBottom: 32 },
  hero: { backgroundColor: CORES.navy, borderRadius: 20, padding: 16, marginBottom: 14 },
  heroTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', gap: 10 },
  heroTag: { color: CORES.yellow, fontSize: 10, fontWeight: '800', letterSpacing: 1 },
  heroTitle: { color: '#FFF', fontSize: 16, fontWeight: '800', marginTop: 2 },
  heroSub: { color: '#CBD5E1', fontSize: 12, marginTop: 2 },
  gpsBtnFull: {
    marginTop: 12,
    backgroundColor: CORES.blue,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingHorizontal: 14,
    paddingVertical: 11,
    borderRadius: 12,
  },
  gpsBtnText: { color: '#FFF', fontSize: 13, fontWeight: '800' },
  locLabel: { color: '#CBD5E1', fontSize: 11, marginTop: 12 },
  chipsRow: { flexDirection: 'row', gap: 8 },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: 'rgba(255,255,255,0.12)',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 16,
  },
  chipActive: { backgroundColor: CORES.yellow },
  chipText: { color: '#E2E8F0', fontSize: 11, fontWeight: '600' },
  chipTextActive: { color: CORES.navy, fontWeight: '800' },
  pushBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: '#FEF3C7',
    borderWidth: 1.5,
    borderColor: '#F59E0B',
    borderRadius: 16,
    padding: 12,
    marginBottom: 12,
  },
  pushIconWrap: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: CORES.coral,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pushTitle: { fontSize: 12, fontWeight: '900', color: '#78350F' },
  pushText: { fontSize: 11, color: '#92400E', marginTop: 1 },
  pushAction: { backgroundColor: CORES.navy, paddingHorizontal: 11, paddingVertical: 7, borderRadius: 9 },
  pushActionText: { color: '#FFF', fontSize: 11, fontWeight: '800' },
  alertBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#E0F2FE',
    borderRadius: 12,
    padding: 12,
    marginBottom: 12,
  },
  alertText: { flex: 1, fontSize: 12, color: CORES.navy, fontWeight: '600' },
  sectionTitle: { fontSize: 14, fontWeight: '800', color: CORES.navy, marginBottom: 10 },
  pontoCard: {
    backgroundColor: '#FFF',
    borderRadius: 16,
    padding: 14,
    marginBottom: 10,
    borderWidth: 1,
    borderColor: CORES.border,
  },
  pontoHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', gap: 10 },
  pontoTitleRow: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  pontoNome: { fontSize: 14, fontWeight: '800', color: CORES.navy },
  pontoCat: { fontSize: 11, color: CORES.muted, marginTop: 2 },
  distPill: { backgroundColor: '#F1F5F9', paddingHorizontal: 9, paddingVertical: 4, borderRadius: 12 },
  distPillNear: { backgroundColor: '#DCFCE7' },
  distText: { fontSize: 11, fontWeight: '800', color: CORES.muted },
  distTextNear: { color: '#15803D' },
  artistaBox: {
    marginTop: 10,
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: '#F1F5F9',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  artistaNome: { fontSize: 13, fontWeight: '700', color: CORES.text },
  langTag: { color: CORES.blue, fontSize: 11, fontWeight: '800' },
  progressoText: { fontSize: 11, color: CORES.muted, marginTop: 2 },
  collectBtn: {
    backgroundColor: CORES.coral,
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderRadius: 10,
    minWidth: 82,
    alignItems: 'center',
  },
  collectBtnDisabled: { backgroundColor: '#CBD5E1' },
  collectBtnText: { color: '#FFF', fontSize: 12, fontWeight: '800' },

  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(15,23,42,0.72)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 16,
  },
  modalSheet: {
    width: '100%',
    maxWidth: 400,
    backgroundColor: '#FFF',
    borderRadius: 24,
    padding: 20,
    alignItems: 'center',
  },
  modalTop: { width: '100%', flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  modalCongrats: { fontSize: 17, fontWeight: '800', color: CORES.navy },
  modalPts: { fontSize: 13, fontWeight: '700', color: CORES.success, marginTop: 4, textAlign: 'center' },
  bonusBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#FEF3C7',
    borderWidth: 1,
    borderColor: '#FCD34D',
    borderRadius: 12,
    padding: 10,
    marginTop: 10,
  },
  bonusBannerText: { flex: 1, fontSize: 11, fontWeight: '700', color: '#78350F' },
  modalCloseBtn: {
    width: '100%',
    backgroundColor: CORES.navy,
    paddingVertical: 12,
    borderRadius: 12,
    alignItems: 'center',
    marginTop: 6,
  },
  modalCloseText: { color: '#FFF', fontWeight: '700', fontSize: 14 },
  surveyInviteBtn: {
    width: '100%',
    backgroundColor: CORES.blue,
    borderRadius: 14,
    paddingVertical: 11,
    paddingHorizontal: 13,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginBottom: 8,
  },
  surveyInviteTitle: { color: '#FFF', fontSize: 12, fontWeight: '900' },
  surveyInviteSub: { color: '#E0F2FE', fontSize: 11, marginTop: 1 },
});
