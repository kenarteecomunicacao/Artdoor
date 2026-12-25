import React, { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Modal,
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

  const carregar = useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiMobile('/api/mobile/ranking');
      setDados(res);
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
        `Voucher ${res.codigo_voucher} gerado! Você trocou ${res.pontos_trocados} pts (${res.percentual_aplicado}%) e continua com ${res.saldo_restante} pts na Mostra.`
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

  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={styles.scroll}
      refreshControl={<RefreshControl refreshing={loading} onRefresh={carregar} />}
    >
      {/* Placar principal fiel ao regulamento: 1º colocado vs. Sua pontuação */}
      <View style={styles.scoreHero}>
        <Text style={styles.heroTag}>RANKING DA MOSTRA • {dados?.mostra?.codigo || 'SALVADOR'}</Text>

        {dados?.apenas_colecionador ? (
          <View style={styles.collectorNotice}>
            <Ionicons name="eye-off-outline" size={18} color={CORES.yellow} />
            <Text style={styles.collectorText}>
              Modo "Apenas Colecionador" ativo. Ative a competição no seu Perfil para disputar prêmios.
            </Text>
          </View>
        ) : (
          <View style={styles.placarRow}>
            <View style={styles.placarCol}>
              <Ionicons name="trophy" size={22} color={CORES.yellow} />
              <Text style={styles.placarLabel}>1º Colocado</Text>
              <Text style={styles.placarNum}>{dados?.primeiro_colocado_pontos ?? 0}</Text>
              <Text style={styles.placarUnit}>pontos</Text>
            </View>
            <View style={styles.placarDiv} />
            <View style={styles.placarCol}>
              <Ionicons name="person-circle-outline" size={22} color="#38BDF8" />
              <Text style={styles.placarLabel}>
                Sua Pontuação {dados?.minha_posicao ? `(#${dados.minha_posicao})` : ''}
              </Text>
              <Text style={styles.placarNum}>{dados?.minha_pontuacao ?? 0}</Text>
              <Text style={styles.placarUnit}>pontos</Text>
            </View>
          </View>
        )}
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

      {/* Prêmios da Rodada (Troca voluntária 70%) */}
      <Text style={styles.sectionTitle}>Prêmios Disponíveis (Troca Voluntária)</Text>
      {loading && !dados ? (
        <ActivityIndicator color={CORES.coral} />
      ) : (dados?.premios || []).length === 0 ? (
        <View style={styles.emptyBox}>
          <Text style={styles.emptyText}>Nenhum prêmio cadastrado nesta Mostra ainda.</Text>
        </View>
      ) : (
        (dados?.premios || []).map((pr: any) => (
          <View key={pr.id} style={styles.premioCard}>
            <View style={styles.premioHeader}>
              <Ionicons name="gift" size={20} color={CORES.coral} />
              <View style={{ flex: 1 }}>
                <Text style={styles.premioNome}>{pr.nome}</Text>
                <Text style={styles.premioMeta}>
                  {pr.parceiro_nome || 'Parceiro Cultural'} •{' '}
                  {pr.rodada_codigo ? `Rodada ${pr.rodada_codigo}` : 'Prêmio Final da Mostra'}
                </Text>
              </View>
            </View>
            {pr.descricao ? <Text style={styles.premioDesc}>{pr.descricao}</Text> : null}

            <View style={styles.premioFooter}>
              <Text style={styles.trocaInfo}>
                Troca voluntária: -{pr.percentual_troca}% pts (mantém {100 - pr.percentual_troca}%)
              </Text>
              <TouchableOpacity
                disabled={Boolean(dados?.apenas_colecionador) || resgatandoId === pr.id}
                style={[
                  styles.resgatarBtn,
                  Boolean(dados?.apenas_colecionador) && styles.resgatarBtnDisabled,
                ]}
                onPress={() => resgatarPremio(pr)}
              >
                {resgatandoId === pr.id ? (
                  <ActivityIndicator color="#FFF" size="small" />
                ) : (
                  <Text style={styles.resgatarBtnText}>
                    {dados?.apenas_colecionador
                      ? 'Indisponível (Modo Colecionador)'
                      : 'Aceitar e Resgatar'}
                  </Text>
                )}
              </TouchableOpacity>
            </View>
          </View>
        ))
      )}

      {/* Meus Vouchers Resgatados */}
      {(dados?.meus_resgates || []).length > 0 && (
        <>
          <Text style={styles.sectionTitle}>Meus Vouchers para Bilheteria / Balcão</Text>
          {dados.meus_resgates.map((v: any) => (
            <View key={v.id} style={styles.voucherCard}>
              <View>
                <Text style={styles.voucherCode}>{v.codigo_voucher}</Text>
                <Text style={styles.voucherTitle}>{v.premio_nome}</Text>
                <Text style={styles.voucherSub}>
                  {v.parceiro_nome || 'Parceiro Artdoor'} • Trocou {v.pontos_trocados} pts ({v.percentual_aplicado}%)
                </Text>
              </View>
              <View style={styles.voucherBadge}>
                <Text style={styles.voucherBadgeText}>{v.status}</Text>
              </View>
            </View>
          ))}
        </>
      )}

      {/* Quiz Cultural Pontuável */}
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

      {/* Modal de confirmação imediata com o código do Voucher */}
      <Modal visible={Boolean(voucherModal)} transparent animationType="fade">
        <View style={styles.modalOverlay}>
          <View style={styles.modalBox}>
            <Ionicons name="checkmark-circle" size={44} color={CORES.success} />
            <Text style={styles.modalTitle}>Prêmio Resgatado!</Text>
            <Text style={styles.modalSub}>{voucherModal?.premio_nome}</Text>
            <View style={styles.voucherHero}>
              <Text style={styles.voucherHeroLabel}>APRESENTE ESTE CÓDIGO NA BILHETERIA</Text>
              <Text style={styles.voucherHeroCode}>{voucherModal?.codigo_voucher}</Text>
            </View>
            <Text style={styles.modalInfo}>
              Você trocou {voucherModal?.pontos_trocados} pts ({voucherModal?.percentual_aplicado}%) e permanece com{' '}
              <Text style={{ fontWeight: '800', color: CORES.navy }}>{voucherModal?.saldo_restante} pts</Text> na Mostra.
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
  heroTag: { color: CORES.yellow, fontSize: 10, fontWeight: '800', letterSpacing: 1, textAlign: 'center' },
  placarRow: { flexDirection: 'row', alignItems: 'center', marginTop: 14 },
  placarCol: { flex: 1, alignItems: 'center' },
  placarDiv: { width: 1, height: 64, backgroundColor: 'rgba(255,255,255,0.18)' },
  placarLabel: { color: '#CBD5E1', fontSize: 11, fontWeight: '700', marginTop: 6, textAlign: 'center' },
  placarNum: { color: '#FFF', fontSize: 28, fontWeight: '900', marginTop: 2 },
  placarUnit: { color: '#94A3B8', fontSize: 11 },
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
  premioDesc: { fontSize: 12, color: CORES.text, marginTop: 8 },
  premioFooter: { marginTop: 12, paddingTop: 10, borderTopWidth: 1, borderTopColor: '#F1F5F9', gap: 8 },
  trocaInfo: { fontSize: 11, color: '#B45309', fontWeight: '700' },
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

  voucherCard: {
    backgroundColor: '#FFFBEB',
    borderWidth: 1.5,
    borderColor: '#FCD34D',
    borderRadius: 14,
    padding: 14,
    marginBottom: 10,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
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
