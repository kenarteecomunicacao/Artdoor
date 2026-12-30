import React, { useRef, useState } from 'react';
import {
  Animated,
  Image,
  Linking,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { API_BASE } from '../api';
import { CORES, PALETAS_OBRA } from '../theme';

interface FlipCard3DProps {
  obraId: number;
  tituloObra: string;
  nomeArtista: string;
  linguagemSigla?: string;
  ehBonus?: boolean;
  tipoMidia?: string;
  arquivoUrl?: string;
  pontoBairro?: string;
  pontoDescricao?: string;
  anuncioTitulo: string;
  anuncioTipo?: string;
  anuncioCta?: string;
  onPressArtista?: () => void;
}

export const FlipCard3D: React.FC<FlipCard3DProps> = ({
  obraId,
  tituloObra,
  nomeArtista,
  linguagemSigla = 'ART',
  ehBonus = false,
  tipoMidia = 'imagem',
  arquivoUrl,
  pontoBairro,
  anuncioTitulo,
  anuncioTipo,
  anuncioCta = 'https://www.artdoor.com.br',
  onPressArtista,
}) => {
  const anim = useRef(new Animated.Value(0)).current;
  const [virada, setVirada] = useState(false);
  const [ampliada, setAmpliada] = useState(false);

  const paleta = PALETAS_OBRA[obraId % PALETAS_OBRA.length];

  function virarCarta() {
    const proximo = !virada;
    setVirada(proximo);
    Animated.spring(anim, {
      toValue: proximo ? 180 : 0,
      friction: 8,
      tension: 12,
      useNativeDriver: true,
    }).start();
  }

  const frontRotate = anim.interpolate({
    inputRange: [0, 180],
    outputRange: ['0deg', '180deg'],
  });

  const backRotate = anim.interpolate({
    inputRange: [0, 180],
    outputRange: ['180deg', '360deg'],
  });

  const frontOpacity = anim.interpolate({
    inputRange: [89, 90],
    outputRange: [1, 0],
    extrapolate: 'clamp',
  });

  const backOpacity = anim.interpolate({
    inputRange: [89, 90],
    outputRange: [0, 1],
    extrapolate: 'clamp',
  });

  const imagemCompleta = arquivoUrl
    ? arquivoUrl.startsWith('http')
      ? arquivoUrl
      : `${API_BASE}${arquivoUrl}`
    : null;

  return (
    <View style={styles.wrapper}>
      <Pressable onPress={virarCarta} style={styles.cardContainer}>
        {/* FRENTE: OBRA DE ARTE (Limpa: Obra + Título + Nome Artístico) */}
        <Animated.View
          style={[
            styles.face,
            {
              backgroundColor: paleta.bg,
              opacity: frontOpacity,
              transform: [{ perspective: 1100 }, { rotateY: frontRotate }],
            },
          ]}
        >
          <View style={[styles.artArea, imagemCompleta ? { backgroundColor: '#FFFFFF' } : null]}>
            {imagemCompleta ? (
              <Image source={{ uri: imagemCompleta }} style={styles.artImage} resizeMode="contain" />
            ) : (
              /* Arte geométrica autoral única por obraId */
              <View style={[styles.artPlaceholder, { backgroundColor: paleta.bg }]}>
                <View style={[styles.orb1, { backgroundColor: paleta.accent1 }]} />
                <View style={[styles.orb2, { backgroundColor: paleta.accent2 }]} />
                <View style={[styles.orb3, { backgroundColor: paleta.accent3 }]} />
                <View style={styles.artFrame}>
                  <Text style={styles.artSigla}>{linguagemSigla}</Text>
                </View>
              </View>
            )}

            {!imagemCompleta && (
              <View style={styles.topBadges}>
                <View style={styles.badgeDark}>
                  <Text style={styles.badgeText}>ARTDOOR</Text>
                </View>
                {ehBonus && (
                  <View style={styles.badgeBonus}>
                    <Ionicons name="sparkles" size={12} color="#78350F" />
                    <Text style={styles.badgeBonusText}>OBRA BÔNUS</Text>
                  </View>
                )}
              </View>
            )}

            {(tipoMidia === 'audio' || tipoMidia === 'video' || tipoMidia === 'imagem_com_audio') && (
              <View style={styles.mediaPill}>
                <Ionicons name="volume-mute-outline" size={13} color="#FFF" />
                <Text style={styles.mediaPillText}>
                  {tipoMidia === 'video' ? 'Vídeo (toque p/ som)' : 'Áudio (modo silencioso)'}
                </Text>
              </View>
            )}
          </View>

          <View style={styles.frontFooter}>
            <View style={styles.frontTitleRow}>
              <Text style={styles.obraTitulo} numberOfLines={1}>
                {tituloObra}
              </Text>
              <View style={styles.footerBadges}>
                {ehBonus && (
                  <View style={styles.badgeBonusSm}>
                    <Ionicons name="sparkles" size={10} color="#78350F" />
                    <Text style={styles.badgeBonusSmText}>BÔNUS</Text>
                  </View>
                )}
                <View style={styles.langPill}>
                  <Text style={styles.langPillText}>{linguagemSigla}</Text>
                </View>
              </View>
            </View>
            <View style={styles.frontFooterRow}>
              <TouchableOpacity onPress={onPressArtista} activeOpacity={0.7}>
                <Text style={styles.artistaLink}>{nomeArtista} →</Text>
              </TouchableOpacity>
              <Text style={styles.flipHint}>Toque p/ virar ↻</Text>
            </View>
          </View>
        </Animated.View>

        {/* VERSO: ANÚNCIO */}
        <Animated.View
          style={[
            styles.face,
            styles.backFace,
            {
              opacity: backOpacity,
              transform: [{ perspective: 1100 }, { rotateY: backRotate }],
            },
          ]}
        >
          <View style={styles.backHeader}>
            <View style={styles.adBadge}>
              <Text style={styles.adBadgeText}>
                {anuncioTipo === 'filantropico' ? 'APOIO CULTURAL' : 'ANÚNCIO'}
              </Text>
            </View>
            {pontoBairro ? (
              <View style={styles.backBairroRow}>
                <Ionicons name="location-outline" size={12} color={CORES.coral} />
                <Text style={styles.backPointLabel} numberOfLines={1}>
                  {pontoBairro}
                </Text>
              </View>
            ) : null}
          </View>

          <View style={styles.backBody}>
            <Image source={require('../../assets/logo-color.png')} style={styles.backLogo} resizeMode="contain" />
            <Text style={styles.adTitle}>{anuncioTitulo}</Text>
            <Text style={styles.adSub}>Mídia com responsabilidade cultural • KEN</Text>

            {anuncioCta ? (
              <TouchableOpacity
                style={styles.ctaButton}
                onPress={() => Linking.openURL(anuncioCta).catch(() => {})}
              >
                <Text style={styles.ctaButtonText}>Saiba mais</Text>
                <Ionicons name="open-outline" size={14} color="#FFF" />
              </TouchableOpacity>
            ) : null}
          </View>

          <View style={{ height: 8 }} />
        </Animated.View>
      </Pressable>

      <View style={styles.actionsRow}>
        <TouchableOpacity style={styles.flipButton} onPress={virarCarta}>
          <Ionicons name="sync-outline" size={16} color={CORES.navy} />
          <Text style={styles.flipButtonText}>
            {virada ? 'Ver frente (Obra)' : 'Ver Anúncio (Verso)'}
          </Text>
        </TouchableOpacity>

        {imagemCompleta ? (
          <TouchableOpacity style={styles.zoomButton} onPress={() => setAmpliada(true)}>
            <Ionicons name="expand-outline" size={15} color="#FFF" />
            <Text style={styles.zoomButtonText}>Ampliar</Text>
          </TouchableOpacity>
        ) : null}
      </View>

      {/* Modal de leitura ampliada em tela cheia */}
      {imagemCompleta ? (
        <Modal visible={ampliada} animationType="fade" transparent onRequestClose={() => setAmpliada(false)}>
          <View style={styles.zoomOverlay}>
            <View style={styles.zoomHeader}>
              <View style={{ flex: 1 }}>
                <Text style={styles.zoomTitle} numberOfLines={1}>{tituloObra}</Text>
                <Text style={styles.zoomSub} numberOfLines={1}>{nomeArtista}</Text>
              </View>
              <TouchableOpacity style={styles.zoomCloseBtn} onPress={() => setAmpliada(false)}>
                <Ionicons name="close" size={22} color="#FFF" />
              </TouchableOpacity>
            </View>
            <ScrollView
              style={{ flex: 1, width: '100%' }}
              contentContainerStyle={styles.zoomScrollContent}
              maximumZoomScale={3}
              minimumZoomScale={1}
            >
              <Image source={{ uri: imagemCompleta }} style={styles.zoomImage} resizeMode="contain" />
            </ScrollView>
          </View>
        </Modal>
      ) : null}
    </View>
  );
};

const styles = StyleSheet.create({
  wrapper: { alignItems: 'center', width: '100%' },
  cardContainer: { width: 268, height: 460, position: 'relative' },
  face: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    borderRadius: 20,
    overflow: 'hidden',
    backfaceVisibility: 'hidden',
    elevation: 6,
    shadowColor: '#000',
    shadowOpacity: 0.22,
    shadowRadius: 14,
    shadowOffset: { width: 0, height: 8 },
  },
  artArea: { flex: 1, position: 'relative' },
  artImage: { width: '100%', height: '100%' },
  artPlaceholder: { flex: 1, overflow: 'hidden', justifyContent: 'center', alignItems: 'center' },
  orb1: { position: 'absolute', width: 150, height: 150, borderRadius: 75, top: -25, right: -20, opacity: 0.85 },
  orb2: { position: 'absolute', width: 210, height: 210, borderRadius: 105, bottom: -70, left: -50, opacity: 0.78 },
  orb3: { position: 'absolute', width: 110, height: 110, borderRadius: 55, bottom: 30, right: 20, opacity: 0.75 },
  artFrame: {
    width: 96,
    height: 96,
    borderRadius: 24,
    borderWidth: 2,
    borderColor: 'rgba(255,255,255,0.45)',
    backgroundColor: 'rgba(15,23,42,0.35)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  artSigla: { color: '#FFF', fontSize: 26, fontWeight: '800', letterSpacing: 2 },
  topBadges: {
    position: 'absolute',
    top: 12,
    left: 12,
    right: 12,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  badgeDark: { backgroundColor: 'rgba(0,0,0,0.55)', paddingHorizontal: 10, paddingVertical: 4, borderRadius: 20 },
  badgeText: { color: '#FFF', fontSize: 10, fontWeight: '800', letterSpacing: 1 },
  badgeBonus: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: CORES.yellow,
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 20,
  },
  badgeBonusText: { color: '#78350F', fontSize: 10, fontWeight: '800' },
  mediaPill: {
    position: 'absolute',
    bottom: 10,
    left: 12,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: 'rgba(0,0,0,0.6)',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 16,
  },
  mediaPillText: { color: '#FFF', fontSize: 11, fontWeight: '600' },
  frontFooter: { backgroundColor: '#0F172A', paddingHorizontal: 14, paddingVertical: 12 },
  frontTitleRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 6 },
  obraTitulo: { color: '#FFF', fontSize: 14, fontWeight: '700', flex: 1 },
  footerBadges: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  langPill: {
    backgroundColor: 'rgba(56,189,248,0.16)',
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 6,
  },
  langPillText: { color: '#7DD3FC', fontSize: 10, fontWeight: '800', letterSpacing: 0.6 },
  badgeBonusSm: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    backgroundColor: CORES.yellow,
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 6,
  },
  badgeBonusSmText: { color: '#78350F', fontSize: 9, fontWeight: '800' },
  frontFooterRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: 5 },
  artistaLink: { color: '#38BDF8', fontSize: 12, fontWeight: '700' },
  flipHint: { color: CORES.yellow, fontSize: 11, fontWeight: '600' },

  backFace: {
    backgroundColor: '#FFFDF5',
    borderWidth: 1.5,
    borderColor: '#FDE68A',
    padding: 18,
    justifyContent: 'space-between',
  },
  backHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
  adBadge: { backgroundColor: '#FEF3C7', paddingHorizontal: 10, paddingVertical: 4, borderRadius: 12 },
  adBadgeText: { color: '#92400E', fontSize: 10, fontWeight: '800', letterSpacing: 0.8 },
  backBairroRow: { flexDirection: 'row', alignItems: 'center', gap: 3, flexShrink: 1, maxWidth: '58%' },
  backPointLabel: { fontSize: 11, color: CORES.muted, fontWeight: '700' },
  backBody: { alignItems: 'center', paddingHorizontal: 8 },
  backLogo: { width: 64, height: 64, marginBottom: 14 },
  adTitle: { fontSize: 16, fontWeight: '800', color: CORES.navy, textAlign: 'center', lineHeight: 22 },
  adSub: { fontSize: 12, color: CORES.muted, textAlign: 'center', marginTop: 6 },
  ctaButton: {
    marginTop: 18,
    backgroundColor: CORES.coral,
    paddingHorizontal: 18,
    paddingVertical: 10,
    borderRadius: 12,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  ctaButtonText: { color: '#FFF', fontWeight: '700', fontSize: 13 },
  backFooter: {
    borderTopWidth: 1,
    borderTopColor: '#F3E8C8',
    paddingTop: 10,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  backPointText: { fontSize: 11, color: CORES.muted, flex: 1 },
  actionsRow: {
    marginTop: 14,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    flexWrap: 'wrap',
  },
  flipButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#E2E8F0',
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderRadius: 20,
  },
  flipButtonText: { fontSize: 12, fontWeight: '700', color: CORES.navy },
  zoomButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: CORES.navy,
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderRadius: 20,
  },
  zoomButtonText: { fontSize: 12, fontWeight: '700', color: '#FFF' },
  zoomOverlay: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.96)',
    paddingTop: 44,
    paddingBottom: 24,
  },
  zoomHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingBottom: 12,
    gap: 12,
  },
  zoomTitle: { color: '#FFF', fontSize: 16, fontWeight: '800' },
  zoomSub: { color: '#94A3B8', fontSize: 12, marginTop: 2 },
  zoomCloseBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: 'rgba(255,255,255,0.16)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  zoomScrollContent: {
    flexGrow: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 12,
  },
  zoomImage: {
    width: '100%',
    aspectRatio: 2 / 3,
    borderRadius: 12,
    backgroundColor: '#FFFFFF',
  },
});
