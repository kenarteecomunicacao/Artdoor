import React, { useCallback, useEffect, useState } from 'react';
import { ScrollView, StyleSheet, Switch, Text, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { apiMobile } from '../api';
import {
  getNotificationPermission,
  requestNotificationPermission,
  triggerLocalNotification,
  unlockAudio,
  type PermStatus,
} from '../notifications';
import { CORES } from '../theme';

interface PerfilScreenProps {
  onLogout: () => void;
  onAtualizado: () => void;
}

const DEFAULT_PREFS = {
  notificacoes_ativas: true,
  sons_ativos: true,
  obras_proximas: true,
  cliques_compartilhados: true,
  autores_completos: false,
  rodadas_premios: true,
  quizzes_pesquisas: true,
};

export const PerfilScreen: React.FC<PerfilScreenProps> = ({ onLogout, onAtualizado }) => {
  const [perfil, setPerfil] = useState<any>(null);
  const [salvando, setSalvando] = useState(false);
  const [permStatus, setPermStatus] = useState<PermStatus>(getNotificationPermission());
  const [avisoTeste, setAvisoTeste] = useState('');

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

  async function alternarNotif(chave: keyof typeof DEFAULT_PREFS, valor: boolean) {
    setSalvando(true);
    const atuais = { ...DEFAULT_PREFS, ...(perfil?.notif_prefs || {}) };
    const novas = { ...atuais, [chave]: valor };
    setPerfil((prev: any) => ({ ...prev, notif_prefs: novas }));
    try {
      await apiMobile('/api/mobile/perfil', {
        method: 'PUT',
        body: JSON.stringify({ notif_prefs: novas }),
      });
      onAtualizado();
    } finally {
      setSalvando(false);
    }
  }

  async function ativarPermissaoAparelho() {
    const res = await requestNotificationPermission();
    setPermStatus(res);
    if (res === 'granted') {
      triggerLocalNotification('Artdoor • Notificações ativadas!', 'Você será avisado ao passar por obras próximas.');
      setAvisoTeste('Notificações do aparelho ativadas com sucesso!');
    } else if (res === 'denied') {
      setAvisoTeste('Permissão bloqueada no navegador. Você ainda verá os alertas dentro do app.');
    } else {
      setAvisoTeste('Alertas internos do aplicativo estão ativos.');
    }
  }

  function testarAlerta() {
    unlockAudio();
    const p = { ...DEFAULT_PREFS, ...(perfil?.notif_prefs || {}) };
    if (!p.notificacoes_ativas) {
      setAvisoTeste('As notificações estão desativadas acima. Habilite "Notificações" para receber alertas.');
      return;
    }
    triggerLocalNotification(
      'Artdoor • Obra próxima!',
      'Uma obra de arte está a 19m de você no Farol da Barra.',
      { notificacoesAtivas: p.notificacoes_ativas, sonsAtivos: p.sons_ativos, tipoSom: 'obra_proxima' }
    );
    setAvisoTeste(
      p.sons_ativos
        ? 'Alerta visual + sonoro disparado! (Na rua, o som + banner avisam ao entrar no raio de 50m.)'
        : 'Alerta visual silencioso disparado! (Sons estão desabilitados acima.)'
    );
  }

  const prefs = { ...DEFAULT_PREFS, ...(perfil?.notif_prefs || {}) };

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

      {/* Preferências de Notificações & Sons (salvas no Supabase) */}
      <View style={styles.card}>
        <View style={styles.cardHeaderRow}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 7 }}>
            <Ionicons name="notifications-outline" size={18} color={CORES.coral} />
            <Text style={styles.cardTitle}>Notificações & Sons</Text>
          </View>
          <View
            style={[
              styles.permBadge,
              permStatus === 'granted' ? styles.permBadgeOk : styles.permBadgeWait,
            ]}
          >
            <Text
              style={[
                styles.permBadgeText,
                permStatus === 'granted' ? { color: '#166534' } : { color: '#92400E' },
              ]}
            >
              {permStatus === 'granted' ? 'Ativadas ✓' : permStatus === 'denied' ? 'Bloqueadas' : 'Visual + Som'}
            </Text>
          </View>
        </View>

        <View style={styles.prefList}>
          <View style={styles.prefItem}>
            <View style={{ flex: 1 }}>
              <Text style={styles.prefTitle}>Habilitar Notificações</Text>
              <Text style={styles.prefSub}>Chave geral para alertas visuais e notificações do Artdoor.</Text>
            </View>
            <Switch
              value={prefs.notificacoes_ativas}
              disabled={salvando}
              onValueChange={(v) => alternarNotif('notificacoes_ativas', v)}
              trackColor={{ false: '#CBD5E1', true: CORES.coral }}
            />
          </View>

          <View style={styles.prefItem}>
            <View style={{ flex: 1 }}>
              <Text style={styles.prefTitle}>Habilitar Sons de Alerta</Text>
              <Text style={styles.prefSub}>Tocar aviso sonoro (e vibração) ao detectar obra próxima e ao coletar.</Text>
            </View>
            <Switch
              value={prefs.sons_ativos}
              disabled={salvando || !prefs.notificacoes_ativas}
              onValueChange={(v) => {
                unlockAudio();
                alternarNotif('sons_ativos', v);
              }}
              trackColor={{ false: '#CBD5E1', true: CORES.blue }}
            />
          </View>

          <View style={styles.prefItem}>
            <View style={{ flex: 1 }}>
              <Text style={styles.prefTitle}>Obras próximas (Geofencing)</Text>
              <Text style={styles.prefSub}>Avise automaticamente quando eu passar no raio de um Ponto de Arte.</Text>
            </View>
            <Switch
              value={prefs.obras_proximas}
              disabled={salvando || !prefs.notificacoes_ativas}
              onValueChange={(v) => alternarNotif('obras_proximas', v)}
              trackColor={{ false: '#CBD5E1', true: CORES.coral }}
            />
          </View>

          <View style={styles.prefItem}>
            <View style={{ flex: 1 }}>
              <Text style={styles.prefTitle}>Cliques em obras compartilhadas</Text>
              <Text style={styles.prefSub}>Avise toda vez que alguém clicar na minha obra compartilhada e eu ganhar pontos.</Text>
            </View>
            <Switch
              value={prefs.cliques_compartilhados}
              disabled={salvando || !prefs.notificacoes_ativas}
              onValueChange={(v) => alternarNotif('cliques_compartilhados', v)}
              trackColor={{ false: '#CBD5E1', true: '#10B981' }}
            />
          </View>

          <View style={styles.prefItem}>
            <View style={{ flex: 1 }}>
              <Text style={styles.prefTitle}>Autores já completos</Text>
              <Text style={styles.prefSub}>Avisar mesmo quando eu já tiver coletado as 5 obras do artista.</Text>
            </View>
            <Switch
              value={prefs.autores_completos}
              disabled={salvando || !prefs.notificacoes_ativas}
              onValueChange={(v) => alternarNotif('autores_completos', v)}
              trackColor={{ false: '#CBD5E1', true: CORES.coral }}
            />
          </View>

          <View style={styles.prefItem}>
            <View style={{ flex: 1 }}>
              <Text style={styles.prefTitle}>Rodadas & Drop Cultural</Text>
              <Text style={styles.prefSub}>Virada semanal às segundas e abertura do Drop Cultural (quinta às 19h).</Text>
            </View>
            <Switch
              value={prefs.rodadas_premios}
              disabled={salvando || !prefs.notificacoes_ativas}
              onValueChange={(v) => alternarNotif('rodadas_premios', v)}
              trackColor={{ false: '#CBD5E1', true: CORES.coral }}
            />
          </View>

          <View style={[styles.prefItem, { borderBottomWidth: 0, paddingBottom: 0 }]}>
            <View style={{ flex: 1 }}>
              <Text style={styles.prefTitle}>Quizzes & Pesquisas</Text>
              <Text style={styles.prefSub}>Avisar quando houver nova atividade cultural valendo pontos.</Text>
            </View>
            <Switch
              value={prefs.quizzes_pesquisas}
              disabled={salvando || !prefs.notificacoes_ativas}
              onValueChange={(v) => alternarNotif('quizzes_pesquisas', v)}
              trackColor={{ false: '#CBD5E1', true: CORES.coral }}
            />
          </View>
        </View>

        <View style={styles.notifActions}>
          <TouchableOpacity style={styles.permBtn} onPress={ativarPermissaoAparelho}>
            <Text style={styles.permBtnText}>Ativar no aparelho</Text>
          </TouchableOpacity>
          <TouchableOpacity style={styles.testBtn} onPress={testarAlerta}>
            <Text style={styles.testBtnText}>Testar alerta + som</Text>
          </TouchableOpacity>
        </View>
        {avisoTeste ? <Text style={styles.avisoTeste}>{avisoTeste}</Text> : null}
      </View>

      {/* Modo Apenas Colecionador (Cláusula XIV do Regulamento) */}
      <View style={styles.card}>
        <View style={styles.switchRow}>
          <View style={{ flex: 1 }}>
            <Text style={styles.cardTitle}>Modo "Apenas Colecionador"</Text>
            <Text style={styles.cardSub}>
              Colecione e compartilhe obras livremente sem participar do ranking ou prêmios.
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
  cardHeaderRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 10 },
  permBadge: { paddingHorizontal: 9, paddingVertical: 3, borderRadius: 10 },
  permBadgeOk: { backgroundColor: '#DCFCE7' },
  permBadgeWait: { backgroundColor: '#FEF3C7' },
  permBadgeText: { fontSize: 10, fontWeight: '800' },
  prefList: { gap: 10 },
  prefItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingBottom: 10,
    borderBottomWidth: 1,
    borderBottomColor: '#F1F5F9',
  },
  prefTitle: { fontSize: 13, fontWeight: '700', color: CORES.navy },
  prefSub: { fontSize: 11, color: CORES.muted, marginTop: 2, lineHeight: 15 },
  notifActions: { flexDirection: 'row', gap: 8, marginTop: 14 },
  permBtn: { flex: 1, backgroundColor: CORES.blue, paddingVertical: 9, borderRadius: 10, alignItems: 'center' },
  permBtnText: { color: '#FFF', fontSize: 12, fontWeight: '800' },
  testBtn: { flex: 1, backgroundColor: '#F1F5F9', paddingVertical: 9, borderRadius: 10, alignItems: 'center' },
  testBtnText: { color: CORES.navy, fontSize: 12, fontWeight: '800' },
  avisoTeste: { marginTop: 10, fontSize: 11, fontWeight: '600', color: CORES.navy, textAlign: 'center' },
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
