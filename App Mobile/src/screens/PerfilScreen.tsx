import React, { useCallback, useEffect, useState } from 'react';
import { ScrollView, StyleSheet, Switch, Text, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { apiMobile } from '../api';
import { CORES } from '../theme';

interface PerfilScreenProps {
  onLogout: () => void;
  onAtualizado: () => void;
}

export const PerfilScreen: React.FC<PerfilScreenProps> = ({ onLogout, onAtualizado }) => {
  const [perfil, setPerfil] = useState<any>(null);
  const [salvando, setSalvando] = useState(false);

  const carregar = useCallback(async () => {
    const res = await apiMobile('/api/mobile/perfil');
    setPerfil(res);
  }, []);

  useEffect(() => {
    carregar();
  }, [carregar]);

  async function alternarColecionador(valor: boolean) {
    setSalvando(true);
    try {
      await apiMobile('/api/mobile/perfil', {
        method: 'PUT',
        body: JSON.stringify({ apenas_colecionador: valor }),
      });
      setPerfil((prev: any) => ({ ...prev, apenas_colecionador: valor }));
      onAtualizado();
    } finally {
      setSalvando(false);
    }
  }

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.scroll}>
      <View style={styles.profileHeader}>
        <View style={styles.avatar}>
          <Text style={styles.avatarText}>
            {String(perfil?.nome || 'AR').slice(0, 2).toUpperCase()}
          </Text>
        </View>
        <Text style={styles.name}>{perfil?.nome || 'Jogador Artdoor'}</Text>
        <Text style={styles.email}>{perfil?.email || ''}</Text>

        <View style={styles.statsRow}>
          <View style={styles.statBox}>
            <Text style={styles.statNum}>{perfil?.estatisticas?.total_coletas ?? 0}</Text>
            <Text style={styles.statLabel}>Obras no Histórico</Text>
          </View>
          <View style={styles.statBox}>
            <Text style={styles.statNum}>{perfil?.estatisticas?.total_compartilhamentos ?? 0}</Text>
            <Text style={styles.statLabel}>Links Gerados</Text>
          </View>
        </View>
      </View>

      {/* Modo Apenas Colecionador (Cláusula XIV do Regulamento) */}
      <View style={styles.card}>
        <View style={styles.switchRow}>
          <View style={{ flex: 1 }}>
            <Text style={styles.cardTitle}>Modo "Apenas Colecionador"</Text>
            <Text style={styles.cardSub}>
              Ative se quiser apenas colecionar obras no álbum sem participar do ranking ou prêmios.
            </Text>
          </View>
          <Switch
            value={Boolean(perfil?.apenas_colecionador)}
            disabled={salvando}
            onValueChange={alternarColecionador}
            trackColor={{ false: '#CBD5E1', true: CORES.coral }}
          />
        </View>
      </View>

      {/* Privacidade LGPD */}
      <View style={styles.card}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          <Ionicons name="lock-closed-outline" size={18} color={CORES.blue} />
          <Text style={styles.cardTitle}>Privacidade & LGPD</Text>
        </View>
        <Text style={styles.cardSub}>
          O Artdoor não armazena seu trajeto contínuo — apenas o momento em que você aceita coletar uma obra.
          Relatórios aos anunciantes são sempre agregados e anonimizados.
        </Text>
      </View>

      <TouchableOpacity style={styles.logoutBtn} onPress={onLogout}>
        <Ionicons name="log-out-outline" size={18} color={CORES.coral} />
        <Text style={styles.logoutText}>Sair da conta</Text>
      </TouchableOpacity>
    </ScrollView>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: CORES.bg },
  scroll: { padding: 16, paddingBottom: 32 },
  profileHeader: {
    backgroundColor: CORES.navy,
    borderRadius: 20,
    padding: 20,
    alignItems: 'center',
    marginBottom: 14,
  },
  avatar: {
    width: 68,
    height: 68,
    borderRadius: 34,
    backgroundColor: CORES.coral,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarText: { color: '#FFF', fontSize: 24, fontWeight: '900' },
  name: { color: '#FFF', fontSize: 18, fontWeight: '800', marginTop: 10 },
  email: { color: '#CBD5E1', fontSize: 12, marginTop: 2 },
  statsRow: { flexDirection: 'row', gap: 12, marginTop: 16, width: '100%' },
  statBox: { flex: 1, backgroundColor: 'rgba(255,255,255,0.1)', borderRadius: 12, padding: 12, alignItems: 'center' },
  statNum: { color: CORES.yellow, fontSize: 22, fontWeight: '900' },
  statLabel: { color: '#E2E8F0', fontSize: 11, marginTop: 2 },
  card: {
    backgroundColor: '#FFF',
    borderRadius: 16,
    padding: 16,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: CORES.border,
  },
  switchRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  cardTitle: { fontSize: 14, fontWeight: '800', color: CORES.navy },
  cardSub: { fontSize: 12, color: CORES.muted, marginTop: 4, lineHeight: 18 },
  logoutBtn: {
    marginTop: 8,
    backgroundColor: '#FFF',
    borderWidth: 1.5,
    borderColor: '#FECACA',
    borderRadius: 14,
    paddingVertical: 14,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  logoutText: { color: CORES.coral, fontWeight: '800', fontSize: 14 },
});
