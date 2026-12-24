import React, { useEffect, useState } from 'react';
import { api, getToken, setToken } from './api';
import type { Cidade, UsuarioAdmin } from './types';
import { LoginPage } from './pages/LoginPage';
import { CitySelectPage } from './pages/CitySelectPage';
import { CityWorkspace } from './pages/CityWorkspace';

export const App: React.FC = () => {
  const [usuario, setUsuario] = useState<UsuarioAdmin | null>(null);
  const [cidadeSelecionada, setCidadeSelecionada] = useState<Cidade | null>(null);
  const [verificando, setVerificando] = useState(true);

  useEffect(() => {
    async function check() {
      if (!getToken()) {
        setVerificando(false);
        return;
      }
      try {
        const res = await api<{ usuario: UsuarioAdmin }>('/api/auth/me');
        setUsuario(res.usuario);
      } catch {
        setToken(null);
      } finally {
        setVerificando(false);
      }
    }
    check();
  }, []);

  function logout() {
    setToken(null);
    setUsuario(null);
    setCidadeSelecionada(null);
  }

  if (verificando) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#F4F6F9] text-sm text-slate-500">
        Carregando Admin Artdoor...
      </div>
    );
  }

  if (!usuario) {
    return <LoginPage onSuccess={setUsuario} />;
  }

  if (!cidadeSelecionada) {
    return (
      <CitySelectPage
        usuario={usuario}
        onSelectCidade={setCidadeSelecionada}
        onLogout={logout}
      />
    );
  }

  return (
    <CityWorkspace
      cidade={cidadeSelecionada}
      usuario={usuario}
      onTrocarCidade={() => setCidadeSelecionada(null)}
      onLogout={logout}
    />
  );
};

export default App;
