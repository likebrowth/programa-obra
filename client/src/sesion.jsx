import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { api } from './api.js';

const Ctx = createContext(null);

export function SesionProvider({ children }) {
  const [user, setUser] = useState(undefined); // undefined = cargando
  const [toast, setToast] = useState(null);

  useEffect(() => {
    api('/api/auth/me').then((r) => setUser(r.user)).catch(() => setUser(null));
    const exp = () => setUser(null);
    window.addEventListener('c10x:sesion-expirada', exp);
    return () => window.removeEventListener('c10x:sesion-expirada', exp);
  }, []);

  const avisar = useCallback((msg, err = false) => {
    setToast({ msg, err, k: Date.now() });
    setTimeout(() => setToast((t) => (t && Date.now() - t.k >= 3400 ? null : t)), 3500);
  }, []);

  const login = async (email, password) => {
    const r = await api('/api/auth/login', { method: 'POST', body: { email, password } });
    setUser(r.user);
    return r.user;
  };
  const logout = async () => {
    await api('/api/auth/logout', { method: 'POST' }).catch(() => {});
    setUser(null);
  };

  return (
    <Ctx.Provider value={{ user, login, logout, avisar }}>
      {children}
      {toast && <div className={`toast ${toast.err ? 'err' : ''}`} role="status">{toast.msg}</div>}
    </Ctx.Provider>
  );
}

export const useSesion = () => useContext(Ctx);
