import React, { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Image,
  Linking,
  Modal,
  Platform,
  RefreshControl,
  ScrollView,
  Share,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { API_BASE, apiMobile } from '../api';
import { CORES } from '../theme';
import { FlipCard3D } from '../components/FlipCard3D';

interface AlbumScreenProps {
  refreshKey: number;
  onPontosAtualizados: () => void;
}

export const AlbumScreen: React.FC<AlbumScreenProps> = ({ refreshKey, onPontosAtualizados }) => {
  const [album, setAlbum] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [cartaAberta, setCartaAberta] = useState<{ obra: any; artista: any } | null>(null);
  const [artistaAberto, setArtistaAberto] = useState<any>(null);
  const [linkGerado, setLinkGerado] = useState<any>(null);
  const [msgClique, setMsgClique] = useState('');

  const carregar = useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiMobile('/api/mobile/album');
      setAlbum(res);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    carregar();
  }, [carregar, refreshKey]);

  async function gerarLinkCompartilhavel(canal: string) {
    if (!cartaAberta?.obra?.coleta_id) return;
    setMsgClique('');
    const res = await apiMobile('/api/mobile/compartilhar', {
      method: 'POST',
      body: JSON.stringify({ coleta_id: cartaAberta.obra.coleta_id, canal }),
    });
    setLinkGerado(res);

    const texto = `Encontrei "${cartaAberta.obra.titulo}" de ${cartaAberta.artista.nome_artistico} no Artdoor! Toque no link para girar a Carta 3D: ${res.url_curta}`;

    if (canal === 'whatsapp') {
      const waUrl = `https://wa.me/?text=${encodeURIComponent(texto)}`;
      if (Platform.OS === 'web' && typeof window !== 'undefined') {
        window.open(waUrl, '_blank', 'noopener,noreferrer');
      } else {
        Linking.openURL(waUrl).catch(() => {});
      }
      setMsgClique('WhatsApp aberto! Assim que seu amigo clicar no link e abrir a Carta 3D, seus pontos (2×) entram automaticamente.');
      return;
    }

    if (canal === 'facebook') {
      const fbUrl = `https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(res.url_curta)}&quote=${encodeURIComponent(texto)}`;
      if (Platform.OS === 'web' && typeof window !== 'undefined') {
        window.open(fbUrl, '_blank', 'noopener,noreferrer');
      } else {
        Linking.openURL(fbUrl).catch(() => {});
      }
      setMsgClique('Link pronto para o Facebook! Cada dispositivo único que abrir a carta gera pontos.');
      return;
    }

    if (canal === 'instagram') {
      try {
        if (Platform.OS === 'web' && typeof navigator !== 'undefined' && navigator.clipboard) {
          await navigator.clipboard.writeText(res.url_curta);
        }
      } catch {
        // ignora
      }
      setMsgClique('Link copiado! No Instagram, cole no Adesivo de Link dos Stories ou envie no Direct para pontuar (2× no 1º clique).');
      return;
    }

    try {
      await Share.share({ message: texto });
    } catch {
      // Exibe o link no card abaixo
    }
  }

  async function copiarLinkGerado() {
    if (!linkGerado?.url_curta) return;
    try {
      if (Platform.OS === 'web' && typeof navigator !== 'undefined' && navigator.clipboard) {
        await navigator.clipboard.writeText(linkGerado.url_curta);
      }
      setMsgClique('Link copiado! Cole no WhatsApp, Instagram Direct ou Stories.');
    } catch {
      setMsgClique(`Copie o link: ${linkGerado.url_curta}`);
    }
  }

  function abrirPreviaLink() {
    if (!linkGerado?.url_curta) return;
    const urlSemContar = `${linkGerado.url_curta}?sem_contar=1`;
    if (Platform.OS === 'web' && typeof window !== 'undefined') {
      window.open(urlSemContar, '_blank', 'noopener,noreferrer');
    } else {
      Linking.openURL(urlSemContar).catch(() => {});
    }
  }

  async function simularClique(ehProprio: boolean) {
    if (!linkGerado?.codigo) return;
    const visitante = ehProprio ? 'meu-proprio-device' : `amigo-${Date.now()}`;
    const res = await apiMobile(`/api/mobile/link/${linkGerado.codigo}/clique`, {
      method: 'POST',
      body: JSON.stringify({ visitante_id: visitante, eh_proprio_jogador: ehProprio }),
    });
    setMsgClique(
      res.valido
        ? `✓ +${res.pontos_gerados} pts! ${res.motivo}`
        : `⚠ ${res.motivo}`
    );
    if (res.valido) onPontosAtualizados();
  }

  return (
    <View style={styles.container}>
      <ScrollView
        contentContainerStyle={styles.scroll}
        refreshControl={<RefreshControl refreshing={loading} onRefresh={carregar} />}
      >
        <View style={styles.headerCard}>
          <Text style={styles.tag}>MEU ÁLBUM DE FIGURINHAS</Text>
          <Text style={styles.title}>{album?.mostra?.codigo || 'Mostra Atual'}</Text>
          <View style={styles.progressBarBg}>
            <View
              style={[
                styles.progressBarFill,
                {
                  width: `${
                    album?.total_possiveis
                      ? Math.round((album.total_coletadas / album.total_possiveis) * 100)
                      : 0
                  }%`,
                },
              ]}
            />
          </View>
          <Text style={styles.progressLabel}>
            {album?.total_coletadas ?? 0} de {album?.total_possiveis ?? 0} obras coletadas
          </Text>
        </View>

        {loading && !album ? (
          <ActivityIndicator size="large" color={CORES.coral} style={{ marginTop: 30 }} />
        ) : (
          (album?.artistas || []).map((art: any) => (
            <View key={art.id} style={styles.artistCard}>
              <TouchableOpacity
                style={styles.artistHeader}
                onPress={() => setArtistaAberto(art)}
              >
                <View style={{ flex: 1 }}>
                  <Text style={styles.artistName}>{art.nome_artistico}</Text>
                  <Text style={styles.artistMeta}>
                    {art.linguagem_nome} ({art.linguagem_sigla}) •{' '}
                    {art.dominio_publico ? 'Domínio Público' : 'Contemporâneo'}
                  </Text>
                </View>
                <View style={styles.artistRight}>
                  <Text style={styles.artistCount}>{art.coletadas}/5</Text>
                  <Text style={styles.bioLink}>Ver bio →</Text>
                </View>
              </TouchableOpacity>

              <View style={styles.obrasGrid}>
                {art.obras.map((obra: any, idx: number) => {
                  const thumbUrl =
                    obra.coletada && obra.arquivo_url
                      ? String(obra.arquivo_url).startsWith('http')
                        ? obra.arquivo_url
                        : `${API_BASE}${obra.arquivo_url}`
                      : null;
                  return (
                    <TouchableOpacity
                      key={obra.id}
                      disabled={!obra.coletada}
                      onPress={() => {
                        setLinkGerado(null);
                        setMsgClique('');
                        setCartaAberta({ obra, artista: art });
                      }}
                      style={[
                        styles.slot,
                        obra.coletada ? styles.slotColetada : styles.slotVazio,
                        obra.eh_bonus && styles.slotBonus,
                      ]}
                    >
                      {thumbUrl ? (
                        <Image source={{ uri: thumbUrl }} style={styles.slotThumb} resizeMode="cover" />
                      ) : obra.eh_bonus ? (
                        <Ionicons
                          name="sparkles"
                          size={16}
                          color={obra.coletada ? '#B45309' : '#94A3B8'}
                        />
                      ) : (
                        <Ionicons
                          name={obra.coletada ? 'checkmark-circle' : 'lock-closed-outline'}
                          size={16}
                          color={obra.coletada ? CORES.success : '#94A3B8'}
                        />
                      )}
                      <Text
                        style={[styles.slotTitle, !obra.coletada && { color: '#94A3B8' }]}
                        numberOfLines={2}
                      >
                        {obra.coletada ? obra.titulo : obra.eh_bonus ? 'Obra Bônus (4/4)' : `Obra #${idx + 1}`}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>
            </View>
          ))
        )}
      </ScrollView>

      {/* Modal Carta Dupla Face 3D + Compartilhamento com Link Rastreável */}
      <Modal visible={Boolean(cartaAberta)} animationType="slide" transparent>
        <View style={styles.modalOverlay}>
          <ScrollView contentContainerStyle={styles.modalScroll}>
            <View style={styles.modalBox}>
              <View style={styles.modalHeader}>
                <Text style={styles.modalTitle}>Carta Dupla Face</Text>
                <TouchableOpacity onPress={() => setCartaAberta(null)}>
                  <Ionicons name="close-circle" size={28} color={CORES.muted} />
                </TouchableOpacity>
              </View>

              {cartaAberta && (
                <>
                  <FlipCard3D
                    obraId={cartaAberta.obra.id}
                    tituloObra={cartaAberta.obra.titulo}
                    nomeArtista={cartaAberta.artista.nome_artistico}
                    linguagemSigla={cartaAberta.artista.linguagem_sigla}
                    ehBonus={cartaAberta.obra.eh_bonus}
                    tipoMidia={cartaAberta.obra.tipo_midia}
                    arquivoUrl={cartaAberta.obra.arquivo_url}
                    pontoBairro={cartaAberta.obra.ponto_bairro}
                    pontoDescricao={cartaAberta.obra.ponto_descricao}
                    anuncioTitulo={cartaAberta.obra.anuncio?.titulo || 'ArtDoor'}
                    anuncioTipo={cartaAberta.obra.anuncio?.tipo}
                    anuncioCta={cartaAberta.obra.anuncio?.cta_url}
                    onPressArtista={() => {
                      const a = cartaAberta.artista;
                      setCartaAberta(null);
                      setArtistaAberto(a);
                    }}
                  />

                  {/* Compartilhamento */}
                  <View style={styles.shareBox}>
                    <Text style={styles.shareTitle}>Compartilhar (Vídeo 3D + Link Rastreável)</Text>
                    <Text style={styles.shareSub}>
                      Ganhe pontos em dobro (2×) no 1º clique único válido de um amigo!
                    </Text>
                    <View style={styles.shareBtns}>
                      <TouchableOpacity
                        style={[styles.netBtn, { backgroundColor: '#16A34A' }]}
                        onPress={() => gerarLinkCompartilhavel('whatsapp')}
                      >
                        <Text style={styles.netBtnText}>WhatsApp</Text>
                      </TouchableOpacity>
                      <TouchableOpacity
                        style={[styles.netBtn, { backgroundColor: '#E1306C' }]}
                        onPress={() => gerarLinkCompartilhavel('instagram')}
                      >
                        <Text style={styles.netBtnText}>Instagram</Text>
                      </TouchableOpacity>
                      <TouchableOpacity
                        style={[styles.netBtn, { backgroundColor: '#1877F2' }]}
                        onPress={() => gerarLinkCompartilhavel('facebook')}
                      >
                        <Text style={styles.netBtnText}>Facebook</Text>
                      </TouchableOpacity>
                    </View>

                    {linkGerado && (
                      <View style={styles.linkCard}>
                        <Text style={styles.linkUrl}>{linkGerado.url_curta}</Text>
                        <View style={styles.simRow}>
                          <TouchableOpacity style={styles.simBtnOk} onPress={copiarLinkGerado}>
                            <Text style={styles.simBtnText}>Copiar link</Text>
                          </TouchableOpacity>
                          <TouchableOpacity
                            style={[styles.simBtnOk, { backgroundColor: CORES.navy }]}
                            onPress={abrirPreviaLink}
                          >
                            <Text style={styles.simBtnText}>Abrir Carta 3D</Text>
                          </TouchableOpacity>
                        </View>
                        <View style={[styles.simRow, { marginTop: 6 }]}>
                          <TouchableOpacity
                            style={[styles.simBtnOk, { backgroundColor: '#10B981' }]}
                            onPress={() => simularClique(false)}
                          >
                            <Text style={styles.simBtnText}>Teste: clique amigo (2×)</Text>
                          </TouchableOpacity>
                          <TouchableOpacity
                            style={styles.simBtnBlock}
                            onPress={() => simularClique(true)}
                          >
                            <Text style={styles.simBtnText}>Teste: auto-clique</Text>
                          </TouchableOpacity>
                        </View>
                        {msgClique ? <Text style={styles.msgClique}>{msgClique}</Text> : null}
                      </View>
                    )}
                  </View>
                </>
              )}
            </View>
          </ScrollView>
        </View>
      </Modal>

      {/* Modal Página do Artista (Foto + Minibio no App) */}
      <Modal visible={Boolean(artistaAberto)} animationType="fade" transparent>
        <View style={styles.modalOverlay}>
          <View style={styles.bioModal}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Página do Artista</Text>
              <TouchableOpacity onPress={() => setArtistaAberto(null)}>
                <Ionicons name="close-circle" size={26} color={CORES.muted} />
              </TouchableOpacity>
            </View>
            {artistaAberto && (
              <View style={{ marginTop: 12 }}>
                {artistaAberto.foto_url ? (
                  <Image
                    source={{
                      uri: String(artistaAberto.foto_url).startsWith('http')
                        ? artistaAberto.foto_url
                        : `${API_BASE}${artistaAberto.foto_url}`,
                    }}
                    style={[styles.avatarCircle, { backgroundColor: '#E2E8F0' }]}
                    resizeMode="cover"
                  />
                ) : (
                  <View style={styles.avatarCircle}>
                    <Text style={styles.avatarInitials}>
                      {String(artistaAberto.nome_artistico || 'A').slice(0, 2).toUpperCase()}
                    </Text>
                  </View>
                )}
                <Text style={styles.bioName}>{artistaAberto.nome_artistico}</Text>
                <Text style={styles.bioSub}>
                  {artistaAberto.nome_completo} • {artistaAberto.linguagem_nome}
                </Text>
                <Text style={styles.bioText}>
                  {artistaAberto.minibio || 'Artista participante da Mostra Artdoor.'}
                </Text>
                <Text style={styles.bioProgress}>
                  Seu progresso neste artista: {artistaAberto.coletadas} de 5 obras coletadas
                </Text>
              </View>
            )}
          </View>
        </View>
      </Modal>
    </View>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: CORES.bg },
  scroll: { padding: 16, paddingBottom: 32 },
  headerCard: { backgroundColor: CORES.navy, borderRadius: 20, padding: 16, marginBottom: 14 },
  tag: { color: CORES.yellow, fontSize: 10, fontWeight: '800', letterSpacing: 1 },
  title: { color: '#FFF', fontSize: 16, fontWeight: '800', marginTop: 2 },
  progressBarBg: { height: 8, backgroundColor: 'rgba(255,255,255,0.2)', borderRadius: 8, marginTop: 12, overflow: 'hidden' },
  progressBarFill: { height: '100%', backgroundColor: CORES.coral, borderRadius: 8 },
  progressLabel: { color: '#CBD5E1', fontSize: 12, marginTop: 6, fontWeight: '600' },

  artistCard: {
    backgroundColor: '#FFF',
    borderRadius: 16,
    padding: 14,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: CORES.border,
  },
  artistHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 },
  artistName: { fontSize: 15, fontWeight: '800', color: CORES.navy },
  artistMeta: { fontSize: 11, color: CORES.muted, marginTop: 2 },
  artistRight: { alignItems: 'flex-end' },
  artistCount: { fontSize: 14, fontWeight: '800', color: CORES.coral },
  bioLink: { fontSize: 11, color: CORES.blue, fontWeight: '700' },
  obrasGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  slot: { width: '31%', minHeight: 68, borderRadius: 12, padding: 8, justifyContent: 'space-between' },
  slotThumb: { width: '100%', height: 52, borderRadius: 8, marginBottom: 6, backgroundColor: '#E2E8F0' },
  slotColetada: { backgroundColor: '#F0FDF4', borderWidth: 1, borderColor: '#86EFAC' },
  slotVazio: { backgroundColor: '#F8FAFC', borderWidth: 1, borderColor: '#E2E8F0', borderStyle: 'dashed' },
  slotBonus: { backgroundColor: '#FFFBEB', borderColor: '#FCD34D' },
  slotTitle: { fontSize: 11, fontWeight: '700', color: CORES.navy, marginTop: 4 },

  modalOverlay: { flex: 1, backgroundColor: 'rgba(15,23,42,0.72)', justifyContent: 'center', padding: 14 },
  modalScroll: { flexGrow: 1, justifyContent: 'center', alignItems: 'center' },
  modalBox: { width: '100%', maxWidth: 400, backgroundColor: '#FFF', borderRadius: 24, padding: 18, alignItems: 'center' },
  modalHeader: { width: '100%', flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 },
  modalTitle: { fontSize: 16, fontWeight: '800', color: CORES.navy },
  shareBox: { width: '100%', marginTop: 14, paddingTop: 14, borderTopWidth: 1, borderTopColor: CORES.border },
  shareTitle: { fontSize: 13, fontWeight: '800', color: CORES.navy },
  shareSub: { fontSize: 11, color: CORES.muted, marginTop: 2 },
  shareBtns: { flexDirection: 'row', gap: 8, marginTop: 10 },
  netBtn: { flex: 1, paddingVertical: 10, borderRadius: 10, alignItems: 'center' },
  netBtnText: { color: '#FFF', fontSize: 12, fontWeight: '800' },
  linkCard: { marginTop: 12, backgroundColor: '#F8FAFC', borderRadius: 12, padding: 10, borderWidth: 1, borderColor: CORES.border },
  linkUrl: { fontSize: 12, fontWeight: '800', color: CORES.blue, textAlign: 'center' },
  simRow: { flexDirection: 'row', gap: 6, marginTop: 8 },
  simBtnOk: { flex: 1, backgroundColor: CORES.navy, paddingVertical: 8, borderRadius: 8, alignItems: 'center' },
  simBtnBlock: { flex: 1, backgroundColor: '#64748B', paddingVertical: 8, borderRadius: 8, alignItems: 'center' },
  simBtnText: { color: '#FFF', fontSize: 10, fontWeight: '700' },
  msgClique: { marginTop: 8, fontSize: 11, fontWeight: '700', color: CORES.navy, textAlign: 'center' },

  bioModal: { width: '100%', maxWidth: 380, alignSelf: 'center', backgroundColor: '#FFF', borderRadius: 24, padding: 20 },
  avatarCircle: {
    width: 64,
    height: 64,
    borderRadius: 32,
    backgroundColor: CORES.navy,
    alignItems: 'center',
    justifyContent: 'center',
    alignSelf: 'center',
  },
  avatarInitials: { color: CORES.yellow, fontSize: 22, fontWeight: '800' },
  bioName: { fontSize: 18, fontWeight: '800', color: CORES.navy, textAlign: 'center', marginTop: 10 },
  bioSub: { fontSize: 12, color: CORES.muted, textAlign: 'center', marginTop: 2 },
  bioText: { fontSize: 13, color: CORES.text, lineHeight: 20, marginTop: 12, textAlign: 'center' },
  bioProgress: {
    marginTop: 14,
    backgroundColor: '#F1F5F9',
    padding: 10,
    borderRadius: 10,
    fontSize: 12,
    fontWeight: '700',
    color: CORES.navy,
    textAlign: 'center',
  },
});
