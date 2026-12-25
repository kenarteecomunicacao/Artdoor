import React, { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { apiMobile } from '../api';
import { CORES } from '../theme';

interface ExtratoScreenProps {
  refreshKey: number;
}

export const ExtratoScreen: React.FC<ExtratoScreenProps> = ({ refreshKey }) => {
  const [dados, setDados] = useState<any>(null);
  const [loading, setLoading] = useState(true);

  const carregar = useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiMobile('/api/mobile/extrato');
      setDados(res);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    carregar();
  }, [carregar, refreshKey]);

  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={styles.scroll}
      refreshControl={<RefreshControl refreshing={loading} onRefresh={carregar} />}
    >
      <View style={styles.saldoCard}>
        <View style={styles.saldoTop}>
          <Ionicons name="shield-checkmark" size={18} color={CORES.yellow} />
          <Text style={styles.saldoTag}>MEU EXTRATO AUDITÁVEL (LEDGER)</Text>
        </View>
        <Text style={styles.saldoNum}>{dados?.saldo_mostra_atual ?? 0} pts</Text>
        <Text style={styles.saldoSub}>
          Saldo acumulado na Mostra vigente (zera ao iniciar a próxima Mostra; seus álbuns são permanentes).
        </Text>
      </View>

      <Text style={styles.sectionTitle}>Movimentações Recentes ({dados?.itens?.length ?? 0})</Text>

      {loading && !dados ? (
        <ActivityIndicator color={CORES.coral} />
      ) : (dados?.itens || []).length === 0 ? (
        <View style={styles.emptyBox}>
          <Text style={styles.emptyText}>
            Nenhuma movimentação ainda. Vá na aba Radar e colete sua primeira obra!
          </Text>
        </View>
      ) : (
        (dados?.itens || []).map((item: any) => {
          const bloqueado = item.status !== 'VALIDO';
          const positivo = item.pontos_delta > 0;
          return (
            <View key={item.id} style={styles.rowCard}>
              <View style={{ flex: 1 }}>
                <View style={styles.rowTop}>
                  <Text style={styles.evento}>{item.tipo_evento}</Text>
                  <View style={[styles.badge, bloqueado ? styles.badgeBlock : styles.badgeOk]}>
                    <Text style={[styles.badgeText, bloqueado ? { color: CORES.coral } : { color: '#166534' }]}>
                      {bloqueado ? 'ANTIFRAUDE' : 'VÁLIDO'}
                    </Text>
                  </View>
                </View>
                <Text style={styles.ref}>{item.referencia}</Text>
                <Text style={styles.motivo}>{item.motivo}</Text>
              </View>
              <Text
                style={[
                  styles.delta,
                  bloqueado ? styles.deltaZero : positivo ? styles.deltaPos : styles.deltaNeg,
                ]}
              >
                {positivo ? `+${item.pontos_delta}` : item.pontos_delta}
              </Text>
            </View>
          );
        })
      )}
    </ScrollView>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: CORES.bg },
  scroll: { padding: 16, paddingBottom: 32 },
  saldoCard: { backgroundColor: CORES.navy, borderRadius: 20, padding: 18, marginBottom: 14 },
  saldoTop: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  saldoTag: { color: CORES.yellow, fontSize: 10, fontWeight: '800', letterSpacing: 1 },
  saldoNum: { color: '#FFF', fontSize: 32, fontWeight: '900', marginTop: 6 },
  saldoSub: { color: '#CBD5E1', fontSize: 11, marginTop: 4, lineHeight: 16 },
  sectionTitle: { fontSize: 14, fontWeight: '800', color: CORES.navy, marginBottom: 10 },
  emptyBox: { backgroundColor: '#FFF', borderRadius: 14, padding: 20, alignItems: 'center' },
  emptyText: { color: CORES.muted, fontSize: 12, textAlign: 'center' },
  rowCard: {
    backgroundColor: '#FFF',
    borderRadius: 14,
    padding: 13,
    marginBottom: 9,
    borderWidth: 1,
    borderColor: CORES.border,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  rowTop: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  evento: { fontSize: 11, fontWeight: '800', color: CORES.navy },
  badge: { paddingHorizontal: 7, paddingVertical: 2, borderRadius: 8 },
  badgeOk: { backgroundColor: '#DCFCE7' },
  badgeBlock: { backgroundColor: '#FEE2E2' },
  badgeText: { fontSize: 9, fontWeight: '800' },
  ref: { fontSize: 12, fontWeight: '600', color: CORES.text, marginTop: 3 },
  motivo: { fontSize: 11, color: CORES.muted, marginTop: 2 },
  delta: { fontSize: 18, fontWeight: '900', minWidth: 46, textAlign: 'right' },
  deltaPos: { color: CORES.success },
  deltaNeg: { color: CORES.coral },
  deltaZero: { color: '#94A3B8' },
});
