import React, { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Modal,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { apiMobile } from '../api';
import { CORES } from '../theme';

export interface FormularioInterativoMobile {
  id: number;
  tipo: 'pesquisa' | 'quiz';
  titulo: string;
  descricao?: string;
  pontuacao: number;
  ponto_id?: number | null;
  ponto_bairro?: string;
  perguntas: Array<{
    id: string;
    enunciado: string;
    tipo_resposta: 'unica' | 'multipla' | 'texto';
    opcoes: string[];
  }>;
}

interface FormularioModalProps {
  formulario: FormularioInterativoMobile | null;
  onClose: () => void;
  onConcluido: (pontosGanhos: number) => void;
}

export const FormularioModal: React.FC<FormularioModalProps> = ({
  formulario,
  onClose,
  onConcluido,
}) => {
  const [respostas, setRespostas] = useState<Record<string, any>>({});
  const [enviando, setEnviando] = useState(false);
  const [erro, setErro] = useState('');
  const [resultado, setResultado] = useState<any>(null);

  useEffect(() => {
    setRespostas({});
    setErro('');
    setResultado(null);
  }, [formulario?.id, formulario?.ponto_id]);

  if (!formulario) return null;

  function selecionarUnica(qid: string, opcao: string) {
    setRespostas((prev) => ({ ...prev, [qid]: opcao }));
  }

  function alternarMultipla(qid: string, opcao: string) {
    setRespostas((prev) => {
      const atual: string[] = Array.isArray(prev[qid]) ? prev[qid] : [];
      const existe = atual.includes(opcao);
      return { ...prev, [qid]: existe ? atual.filter((x) => x !== opcao) : [...atual, opcao] };
    });
  }

  async function enviar() {
    setErro('');
    for (const q of formulario!.perguntas) {
      const v = respostas[q.id];
      if (q.tipo_resposta === 'multipla') {
        if (!Array.isArray(v) || v.length === 0) {
          setErro('Responda todas as perguntas antes de enviar.');
          return;
        }
      } else if (!v || !String(v).trim()) {
        setErro('Responda todas as perguntas antes de enviar.');
        return;
      }
    }

    setEnviando(true);
    try {
      const res = await apiMobile(`/api/mobile/formularios/${formulario!.id}/responder`, {
        method: 'POST',
        body: JSON.stringify({
          ponto_id: formulario!.ponto_id || null,
          respostas,
        }),
      });
      setResultado(res);
      onConcluido(Number(res.pontos_ganhos || 0));
    } catch (e: any) {
      setErro(e?.message || 'Erro ao enviar respostas.');
    } finally {
      setEnviando(false);
    }
  }

  const ehQuiz = formulario.tipo === 'quiz';

  return (
    <Modal visible={Boolean(formulario)} transparent animationType="slide" onRequestClose={onClose}>
      <View style={styles.overlay}>
        <ScrollView contentContainerStyle={styles.scroll}>
          <View style={styles.box}>
            <View style={styles.header}>
              <View style={{ flex: 1 }}>
                <Text style={styles.tag}>
                  {ehQuiz
                    ? `QUIZ CULTURAL • +${formulario.pontuacao} PTS`
                    : `PESQUISA ANÔNIMA (LGPD) • +${formulario.pontuacao} PTS`}
                </Text>
                <Text style={styles.title}>{formulario.titulo}</Text>
                {formulario.ponto_bairro ? (
                  <Text style={styles.sub}>📍 Local: {formulario.ponto_bairro}</Text>
                ) : null}
              </View>
              <TouchableOpacity onPress={onClose}>
                <Ionicons name="close-circle" size={28} color={CORES.muted} />
              </TouchableOpacity>
            </View>

            {formulario.descricao ? <Text style={styles.desc}>{formulario.descricao}</Text> : null}

            {resultado ? (
              <View style={styles.resultBox}>
                <Ionicons name="checkmark-circle" size={42} color={CORES.success} />
                <Text style={styles.resultTitle}>
                  {resultado.pontos_ganhos > 0
                    ? `+${resultado.pontos_ganhos} pontos creditados!`
                    : 'Participação registrada!'}
                </Text>
                {ehQuiz && resultado.acertos !== null && resultado.acertos !== undefined ? (
                  <Text style={styles.resultSub}>
                    Você acertou {resultado.acertos} de {resultado.total_perguntas} pergunta(s) — e pontuou pela
                    participação!
                  </Text>
                ) : (
                  <Text style={styles.resultSub}>
                    Obrigado! Suas respostas foram gravadas de forma 100% anônima para melhorar a programação cultural
                    deste local.
                  </Text>
                )}

                {ehQuiz && Array.isArray(resultado.correcao) && resultado.correcao.length > 0 && (
                  <View style={styles.correcaoList}>
                    {resultado.correcao.map((c: any, idx: number) => (
                      <View key={c.pergunta_id || idx} style={styles.correcaoItem}>
                        <Text style={[styles.correcaoTitle, { color: c.acertou ? '#166534' : CORES.coral }]}>
                          {idx + 1}. {c.acertou ? '✓ Acertou!' : `Resposta correta: ${c.correta_opcao}`}
                        </Text>
                        {c.explicacao ? <Text style={styles.correcaoExp}>{c.explicacao}</Text> : null}
                      </View>
                    ))}
                  </View>
                )}

                <TouchableOpacity style={styles.closeBtn} onPress={onClose}>
                  <Text style={styles.closeBtnText}>Fechar</Text>
                </TouchableOpacity>
              </View>
            ) : (
              <>
                {!ehQuiz && (
                  <View style={styles.lgpdPill}>
                    <Ionicons name="shield-checkmark" size={14} color="#047857" />
                    <Text style={styles.lgpdPillText}>
                      Respostas 100% anônimas — não vinculadas ao seu nome nem e-mail.
                    </Text>
                  </View>
                )}

                {formulario.perguntas.map((q, idx) => (
                  <View key={q.id} style={styles.qCard}>
                    <Text style={styles.qTitle}>
                      {idx + 1}. {q.enunciado}
                    </Text>

                    {q.tipo_resposta === 'texto' ? (
                      <TextInput
                        value={String(respostas[q.id] || '')}
                        onChangeText={(txt) => setRespostas((prev) => ({ ...prev, [q.id]: txt }))}
                        placeholder="Digite sua resposta..."
                        style={styles.textInput}
                      />
                    ) : (
                      <View style={styles.optsWrap}>
                        {q.opcoes.map((op) => {
                          const marcada =
                            q.tipo_resposta === 'multipla'
                              ? Array.isArray(respostas[q.id]) && respostas[q.id].includes(op)
                              : respostas[q.id] === op;
                          return (
                            <TouchableOpacity
                              key={op}
                              style={[styles.optBtn, marcada && styles.optBtnActive]}
                              onPress={() =>
                                q.tipo_resposta === 'multipla'
                                  ? alternarMultipla(q.id, op)
                                  : selecionarUnica(q.id, op)
                              }
                            >
                              <Ionicons
                                name={
                                  q.tipo_resposta === 'multipla'
                                    ? marcada
                                      ? 'checkbox'
                                      : 'square-outline'
                                    : marcada
                                    ? 'radio-button-on'
                                    : 'radio-button-off'
                                }
                                size={18}
                                color={marcada ? '#FFF' : CORES.muted}
                              />
                              <Text style={[styles.optText, marcada && { color: '#FFF' }]}>{op}</Text>
                            </TouchableOpacity>
                          );
                        })}
                      </View>
                    )}
                  </View>
                ))}

                {erro ? (
                  <View style={styles.errBox}>
                    <Text style={styles.errText}>{erro}</Text>
                  </View>
                ) : null}

                <TouchableOpacity
                  disabled={enviando}
                  style={[styles.submitBtn, enviando && { opacity: 0.6 }]}
                  onPress={enviar}
                >
                  {enviando ? (
                    <ActivityIndicator color="#FFF" size="small" />
                  ) : (
                    <Text style={styles.submitBtnText}>
                      Enviar e ganhar +{formulario.pontuacao} pts
                    </Text>
                  )}
                </TouchableOpacity>
              </>
            )}
          </View>
        </ScrollView>
      </View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  overlay: { flex: 1, backgroundColor: 'rgba(15,23,42,0.72)', justifyContent: 'center', padding: 14 },
  scroll: { flexGrow: 1, justifyContent: 'center' },
  box: {
    width: '100%',
    maxWidth: 420,
    alignSelf: 'center',
    backgroundColor: '#FFF',
    borderRadius: 22,
    padding: 18,
    gap: 12,
  },
  header: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', gap: 10 },
  tag: { fontSize: 10, fontWeight: '800', color: CORES.blue, letterSpacing: 0.7 },
  title: { fontSize: 17, fontWeight: '900', color: CORES.navy, marginTop: 2 },
  sub: { fontSize: 11, color: CORES.coral, fontWeight: '700', marginTop: 2 },
  desc: { fontSize: 12, color: CORES.muted, lineHeight: 17 },
  lgpdPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#ECFDF5',
    borderWidth: 1,
    borderColor: '#A7F3D0',
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 7,
  },
  lgpdPillText: { flex: 1, fontSize: 11, color: '#065F46', fontWeight: '600' },
  qCard: {
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 14,
    padding: 12,
    gap: 8,
  },
  qTitle: { fontSize: 13, fontWeight: '800', color: CORES.navy },
  optsWrap: { gap: 7 },
  optBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#FFF',
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 9,
  },
  optBtnActive: { backgroundColor: CORES.navy, borderColor: CORES.navy },
  optText: { flex: 1, fontSize: 12, fontWeight: '700', color: CORES.navy },
  textInput: {
    backgroundColor: '#FFF',
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 8,
    fontSize: 13,
    color: CORES.navy,
  },
  errBox: { backgroundColor: '#FEF2F2', borderWidth: 1, borderColor: '#FECACA', borderRadius: 10, padding: 10 },
  errText: { color: CORES.coral, fontSize: 12, fontWeight: '700' },
  submitBtn: { backgroundColor: CORES.coral, paddingVertical: 13, borderRadius: 12, alignItems: 'center' },
  submitBtnText: { color: '#FFF', fontSize: 14, fontWeight: '900' },
  resultBox: { alignItems: 'center', gap: 10, paddingVertical: 8 },
  resultTitle: { fontSize: 18, fontWeight: '900', color: CORES.navy, textAlign: 'center' },
  resultSub: { fontSize: 12, color: CORES.muted, textAlign: 'center', lineHeight: 18 },
  correcaoList: { width: '100%', gap: 8, marginTop: 4 },
  correcaoItem: {
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 10,
    padding: 10,
    gap: 3,
  },
  correcaoTitle: { fontSize: 12, fontWeight: '800' },
  correcaoExp: { fontSize: 11, color: CORES.muted, lineHeight: 16 },
  closeBtn: { width: '100%', backgroundColor: CORES.navy, paddingVertical: 12, borderRadius: 12, alignItems: 'center', marginTop: 6 },
  closeBtnText: { color: '#FFF', fontSize: 14, fontWeight: '800' },
});
