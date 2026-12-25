import React, { useState } from 'react';
import {
  ActivityIndicator,
  Image,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { apiMobile, setToken } from '../api';
import { CORES } from '../theme';

interface LoginScreenProps {
  onAuth: (jogador: any) => void;
}

export const LoginScreen: React.FC<LoginScreenProps> = ({ onAuth }) => {
  const [modo, setModo] = useState<'login' | 'cadastro'>('login');
  const [nome, setNome] = useState('');
  const [email, setEmail] = useState('jogador@artdoor.com.br');
  const [senha, setSenha] = useState('artdoor2026');
  const [faixa, setFaixa] = useState('25-34');
  const [bairro, setBairro] = useState('');
  const [erro, setErro] = useState('');
  const [loading, setLoading] = useState(false);

  async function enviar() {
    setErro('');
    setLoading(true);
    try {
      if (modo === 'login') {
        const res = await apiMobile('/api/mobile/login', {
          method: 'POST',
          body: JSON.stringify({ email, senha }),
        });
        await setToken(res.token);
        onAuth(res.jogador);
      } else {
        const res = await apiMobile('/api/mobile/cadastro', {
          method: 'POST',
          body: JSON.stringify({ nome, email, senha, faixa_etaria: faixa, bairro }),
        });
        await setToken(res.token);
        onAuth(res.jogador);
      }
    } catch (e: any) {
      setErro(e.message || 'Erro ao autenticar.');
    } finally {
      setLoading(false);
    }
  }

  return (
    <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={styles.root}>
      <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">
        <View style={styles.card}>
          <Image
            source={require('../../assets/logotipo-slogan-color.png')}
            style={styles.logo}
            resizeMode="contain"
          />

          <View style={styles.switchRow}>
            <TouchableOpacity
              onPress={() => {
                setModo('login');
                setErro('');
              }}
              style={[styles.switchBtn, modo === 'login' && styles.switchBtnActive]}
            >
              <Text style={[styles.switchText, modo === 'login' && styles.switchTextActive]}>Entrar</Text>
            </TouchableOpacity>
            <TouchableOpacity
              onPress={() => {
                setModo('cadastro');
                setEmail('');
                setSenha('');
                setErro('');
              }}
              style={[styles.switchBtn, modo === 'cadastro' && styles.switchBtnActive]}
            >
              <Text style={[styles.switchText, modo === 'cadastro' && styles.switchTextActive]}>Criar Conta</Text>
            </TouchableOpacity>
          </View>

          {modo === 'cadastro' && (
            <View style={styles.field}>
              <Text style={styles.label}>Nome</Text>
              <TextInput
                value={nome}
                onChangeText={setNome}
                placeholder="Seu nome completo"
                style={styles.input}
              />
            </View>
          )}

          <View style={styles.field}>
            <Text style={styles.label}>E-mail</Text>
            <TextInput
              value={email}
              onChangeText={setEmail}
              keyboardType="email-address"
              autoCapitalize="none"
              placeholder="seu@email.com"
              style={styles.input}
            />
          </View>

          <View style={styles.field}>
            <Text style={styles.label}>Senha</Text>
            <TextInput
              value={senha}
              onChangeText={setSenha}
              secureTextEntry
              placeholder="••••••••"
              style={styles.input}
            />
          </View>

          {modo === 'cadastro' && (
            <View style={styles.row2}>
              <View style={{ flex: 1 }}>
                <Text style={styles.label}>Faixa etária (opcional)</Text>
                <TextInput
                  value={faixa}
                  onChangeText={setFaixa}
                  placeholder="Ex.: 25-34"
                  style={styles.input}
                />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.label}>Bairro (opcional)</Text>
                <TextInput
                  value={bairro}
                  onChangeText={setBairro}
                  placeholder="Ex.: Barra"
                  style={styles.input}
                />
              </View>
            </View>
          )}

          {erro ? (
            <View style={styles.errBox}>
              <Text style={styles.errText}>{erro}</Text>
            </View>
          ) : null}

          <TouchableOpacity style={styles.primaryBtn} onPress={enviar} disabled={loading}>
            {loading ? (
              <ActivityIndicator color="#FFF" />
            ) : (
              <Text style={styles.primaryBtnText}>
                {modo === 'login' ? 'Entrar no Artdoor' : 'Cadastrar e Começar'}
              </Text>
            )}
          </TouchableOpacity>

          {modo === 'login' && (
            <Text style={styles.hint}>
              Conta de teste pré-preenchida: jogador@artdoor.com.br / artdoor2026
            </Text>
          )}
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
};

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: CORES.bg },
  scroll: { flexGrow: 1, justifyContent: 'center', alignItems: 'center', padding: 20 },
  card: {
    width: '100%',
    maxWidth: 400,
    backgroundColor: CORES.card,
    borderRadius: 24,
    padding: 24,
    borderWidth: 1,
    borderColor: CORES.border,
  },
  logo: { width: '82%', height: 84, alignSelf: 'center', marginBottom: 20 },
  switchRow: {
    flexDirection: 'row',
    backgroundColor: '#F1F5F9',
    borderRadius: 12,
    padding: 4,
    marginBottom: 18,
  },
  switchBtn: { flex: 1, paddingVertical: 8, borderRadius: 9, alignItems: 'center' },
  switchBtnActive: { backgroundColor: CORES.navy },
  switchText: { fontSize: 13, fontWeight: '700', color: CORES.muted },
  switchTextActive: { color: '#FFF' },
  field: { marginBottom: 12 },
  row2: { flexDirection: 'row', gap: 10, marginBottom: 12 },
  label: { fontSize: 11, fontWeight: '700', color: CORES.muted, textTransform: 'uppercase', marginBottom: 5 },
  input: {
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: 12,
    paddingHorizontal: 13,
    paddingVertical: 11,
    fontSize: 14,
    backgroundColor: '#FFF',
    color: CORES.text,
  },
  errBox: { backgroundColor: '#FEF2F2', borderWidth: 1, borderColor: '#FECACA', padding: 10, borderRadius: 10, marginBottom: 12 },
  errText: { color: CORES.coral, fontSize: 12, fontWeight: '600' },
  primaryBtn: {
    backgroundColor: CORES.coral,
    paddingVertical: 14,
    borderRadius: 14,
    alignItems: 'center',
    marginTop: 4,
  },
  primaryBtnText: { color: '#FFF', fontWeight: '800', fontSize: 15 },
  hint: { textAlign: 'center', fontSize: 11, color: CORES.muted, marginTop: 14 },
});
