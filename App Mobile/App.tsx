import React, { useEffect, useState } from 'react';
import { Image, Platform, SafeAreaView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { Ionicons } from '@expo/vector-icons';
import { apiMobile, getToken, setToken } from './src/api';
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
