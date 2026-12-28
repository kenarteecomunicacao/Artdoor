import React, { useEffect, useRef, useState } from 'react';
import { Image, Platform, SafeAreaView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { StatusBar } from 'expo-status-bar';
import { Ionicons } from '@expo/vector-icons';
import { apiMobile, getToken, setToken } from './src/api';
import { triggerLocalNotification } from './src/notifications';
import { CORES } from './src/theme';
import { LoginScreen } from './src/screens/LoginScreen';
import { RadarScreen } from './src/screens/RadarScreen';
import { AlbumScreen } from './src/screens/AlbumScreen';
import { RankingScreen } from './src/screens/RankingScreen';
import { ExtratoScreen } from './src/screens/ExtratoScreen';
import { PerfilScreen } from './src/screens/PerfilScreen';

type AbaMobile = 'radar' | 'album' | 'ranking' | 'extrato' | 'perfil';

export default function App() {
  const [jogador, setJogador] = useState<any>(null);
  const [checando, setChecando] = useState(true);
  const [aba, setAba] = useState<AbaMobile>('radar');
  const [refreshKey, setRefreshKey] = useState(0);
  const [alertaClique, setAlertaClique] = useState<{
    pontos: number;
    qtd: number;
    referencia: string;
    motivo: string;
  } | null>(null);
  const ultimoCliqueIdRef = useRef<number | null>(null);

  useEffect(() => {
    if (!jogador) {
      ultimoCliqueIdRef.current = null;
      setAlertaClique(null);
      return;
    }

    let ativo = true;
    const storageKey = `@artdoor_ultimo_clique_id_${String(jogador.email || jogador.id).toLowerCase()}`;

    async function carregarUltimoVisto(): Promise<number | null> {
      if (ultimoCliqueIdRef.current !== null) return ultimoCliqueIdRef.current;
      try {
        const salvo = await AsyncStorage.getItem(storageKey);
        if (salvo !== null && Number.isFinite(Number(salvo))) {
          ultimoCliqueIdRef.current = Number(salvo);
          return ultimoCliqueIdRef.current;
        }
      } catch {
        // ignora falha de leitura
      }
      return null;
    }

    async function salvarUltimoVisto(id: number) {
      ultimoCliqueIdRef.current = id;
      try {
        await AsyncStorage.setItem(storageKey, String(id));
      } catch {
        // ignora falha de escrita
      }
    }

    async function checarCliques() {
      try {
        const visto = await carregarUltimoVisto();
        const qs = visto !== null ? `?desde_id=${visto}` : '';
        const res = await apiMobile(`/api/mobile/notificacoes/cliques${qs}`);
        if (!ativo) return;

        // Apenas na 1ª abertura absoluta neste celular inicializa o marcador sem disparar histórico antigo
        if (visto === null) {
          await salvarUltimoVisto(Number(res.ultimo_id || 0));
          return;
        }

        const novoMax = Number(res.ultimo_id || visto);
        if (novoMax > visto) {
          await salvarUltimoVisto(novoMax);
        }

        const prefs = {
          notificacoes_ativas: true,
          sons_ativos: true,
          cliques_compartilhados: true,
          ...(res.notif_prefs || {}),
        };

        if (Array.isArray(res.novos) && res.novos.length > 0) {
          const totalPts = res.novos.reduce((s: number, n: any) => s + Number(n.pontos_delta || 0), 0);
          const ultimo = res.novos[res.novos.length - 1];
          setRefreshKey((k) => k + 1);

          if (prefs.notificacoes_ativas && prefs.cliques_compartilhados) {
            setAlertaClique({
              pontos: totalPts,
              qtd: res.novos.length,
              referencia: ultimo.referencia || 'Obra compartilhada',
              motivo: ultimo.motivo || 'Alguém abriu o link da sua obra!',
            });
            triggerLocalNotification(
              `+${totalPts} pts no Artdoor!`,
              `Alguém clicou na sua obra compartilhada (${ultimo.referencia})!`,
              {
                notificacoesAtivas: prefs.notificacoes_ativas,
                sonsAtivos: prefs.sons_ativos,
                tipoSom: 'clique_link',
              }
            );
          }
        }
      } catch {
        // ignora erro temporário de rede durante polling leve
      }
    }

    checarCliques();
    const timer = setInterval(checarCliques, 10000);
    const onFocus = () => checarCliques();
    const onVisChange = () => {
      if (typeof document !== 'undefined' && document.visibilityState === 'visible') {
        checarCliques();
      }
    };
    if (Platform.OS === 'web' && typeof window !== 'undefined') {
      window.addEventListener('focus', onFocus);
      document.addEventListener('visibilitychange', onVisChange);
    }
    return () => {
      ativo = false;
      clearInterval(timer);
      if (Platform.OS === 'web' && typeof window !== 'undefined') {
        window.removeEventListener('focus', onFocus);
        document.removeEventListener('visibilitychange', onVisChange);
      }
    };
  }, [jogador]);

  useEffect(() => {
    async function boot() {
      const tk = await getToken();
      if (!tk) {
        setChecando(false);
        return;
      }
      try {
        const p = await apiMobile('/api/mobile/perfil');
        setJogador(p);
      } catch {
        await setToken(null);
      } finally {
        setChecando(false);
      }
    }
    boot();
  }, []);

  async function logout() {
    await setToken(null);
    setJogador(null);
    setAba('radar');
  }

  const dispararRefresh = () => setRefreshKey((k) => k + 1);

  if (checando) {
    return (
      <SafeAreaView style={styles.center}>
        <Text style={{ color: CORES.muted }}>Carregando Artdoor...</Text>
      </SafeAreaView>
    );
  }

  if (!jogador) {
    return (
      <SafeAreaView style={styles.outerShell}>
        <StatusBar style="dark" />
        <LoginScreen onAuth={setJogador} />
      </SafeAreaView>
    );
  }

  const tabs: Array<{ id: AbaMobile; label: string; icon: any }> = [
    { id: 'radar', label: 'Radar', icon: 'radio-outline' },
    { id: 'album', label: 'Álbum', icon: 'albums-outline' },
    { id: 'ranking', label: 'Ranking', icon: 'trophy-outline' },
    { id: 'extrato', label: 'Extrato', icon: 'receipt-outline' },
    { id: 'perfil', label: 'Perfil', icon: 'person-outline' },
  ];

  return (
    <SafeAreaView style={styles.outerShell}>
      <StatusBar style="light" />
      <View style={styles.phoneFrame}>
        {/* Header oficial */}
        <View style={styles.header}>
          <View style={styles.headerLeft}>
            <Image source={require('./assets/logo-color.png')} style={styles.headerLogo} resizeMode="contain" />
            <View>
              <Text style={styles.headerTitle}>Artdoor</Text>
              <Text style={styles.headerSub}>Salvador • KEN</Text>
            </View>
          </View>
          <View style={styles.headerPill}>
            <Text style={styles.headerPillText}>{jogador.nome?.split(' ')[0]}</Text>
          </View>
        </View>

        {/* Banner global de notificação quando alguém clica numa obra compartilhada e gera pontos */}
        {alertaClique && (
          <View style={styles.clickToast}>
            <View style={styles.clickToastIcon}>
              <Ionicons name="sparkles" size={18} color="#FFF" />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.clickToastTitle}>
                Você ganhou +{alertaClique.pontos} pts!
              </Text>
              <Text style={styles.clickToastSub} numberOfLines={2}>
                {alertaClique.qtd > 1
                  ? `${alertaClique.qtd} cliques nas suas obras compartilhadas!`
                  : `Alguém abriu sua obra compartilhada • ${alertaClique.motivo}`}
              </Text>
            </View>
            <TouchableOpacity
              style={styles.clickToastBtn}
              onPress={() => {
                setAlertaClique(null);
                setAba('extrato');
              }}
            >
              <Text style={styles.clickToastBtnText}>Extrato</Text>
            </TouchableOpacity>
            <TouchableOpacity onPress={() => setAlertaClique(null)} style={{ padding: 4 }}>
              <Ionicons name="close" size={18} color="#065F46" />
            </TouchableOpacity>
          </View>
        )}

        {/* Conteúdo da aba ativa */}
        <View style={{ flex: 1 }}>
          {aba === 'radar' && <RadarScreen onColetaFeita={dispararRefresh} />}
          {aba === 'album' && <AlbumScreen refreshKey={refreshKey} onPontosAtualizados={dispararRefresh} />}
          {aba === 'ranking' && <RankingScreen refreshKey={refreshKey} onPontosAtualizados={dispararRefresh} />}
          {aba === 'extrato' && <ExtratoScreen refreshKey={refreshKey} />}
          {aba === 'perfil' && <PerfilScreen onLogout={logout} onAtualizado={dispararRefresh} />}
        </View>

        {/* Barra inferior de navegação */}
        <View style={styles.tabBar}>
          {tabs.map((t) => {
            const ativo = aba === t.id;
            return (
              <TouchableOpacity key={t.id} style={styles.tabItem} onPress={() => setAba(t.id)}>
                <Ionicons name={t.icon} size={21} color={ativo ? CORES.coral : CORES.muted} />
                <Text style={[styles.tabLabel, ativo && styles.tabLabelActive]}>{t.label}</Text>
              </TouchableOpacity>
            );
          })}
        </View>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: CORES.bg },
  outerShell: {
    flex: 1,
    backgroundColor: Platform.OS === 'web' ? '#0F172A' : CORES.navy,
    alignItems: 'center',
  },
  phoneFrame: {
    flex: 1,
    width: '100%',
    maxWidth: Platform.OS === 'web' ? 430 : undefined,
    backgroundColor: CORES.bg,
    overflow: 'hidden',
  },
  header: {
    backgroundColor: CORES.navy,
    paddingHorizontal: 16,
    paddingVertical: 12,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  headerLeft: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  headerLogo: { width: 34, height: 34, backgroundColor: '#FFF', borderRadius: 10, padding: 3 },
  headerTitle: { color: '#FFF', fontSize: 17, fontWeight: '900', lineHeight: 20 },
  headerSub: { color: '#CBD5E1', fontSize: 10, fontWeight: '600' },
  headerPill: { backgroundColor: 'rgba(255,255,255,0.14)', paddingHorizontal: 10, paddingVertical: 5, borderRadius: 14 },
  headerPillText: { color: '#FFF', fontSize: 12, fontWeight: '700' },

  clickToast: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: '#DCFCE7',
    borderBottomWidth: 1.5,
    borderBottomColor: '#10B981',
    paddingHorizontal: 14,
    paddingVertical: 10,
  },
  clickToastIcon: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: '#10B981',
    alignItems: 'center',
    justifyContent: 'center',
  },
  clickToastTitle: { color: '#065F46', fontSize: 13, fontWeight: '900' },
  clickToastSub: { color: '#047857', fontSize: 11, marginTop: 1 },
  clickToastBtn: {
    backgroundColor: '#065F46',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
  },
  clickToastBtnText: { color: '#FFF', fontSize: 11, fontWeight: '800' },

  tabBar: {
    flexDirection: 'row',
    backgroundColor: '#FFF',
    borderTopWidth: 1,
    borderTopColor: CORES.border,
    paddingVertical: 8,
  },
  tabItem: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 2 },
  tabLabel: { fontSize: 10, fontWeight: '700', color: CORES.muted },
  tabLabelActive: { color: CORES.coral },
});
