import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useSesion } from '../sesion.jsx';

export default function Login() {
  const { login } = useSesion();
  const nav = useNavigate();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [cargando, setCargando] = useState(false);

  const enviar = async (e) => {
    e.preventDefault();
    setError(''); setCargando(true);
    try {
      const u = await login(email, password);
      nav(u.rol === 'admin' ? '/admin/proyectos' : '/proyectos', { replace: true });
    } catch (err) {
      setError(err.message);
    } finally { setCargando(false); }
  };

  return (
    <div className="login-wrap">
      <div className="login">
        <div className="card">
          <img src="/logo.png" alt="CASAS 10X" />
          <div className="sub">Control de obra y expedientes por vivienda</div>
          <form onSubmit={enviar} className="stack">
            <label className="campo"><span>Usuario o correo</span>
              <input className="input" type="text" autoComplete="username" inputMode="email" autoCapitalize="none" value={email}
                onChange={(e) => setEmail(e.target.value)} required placeholder="nombre@casas10x.com" />
            </label>
            <label className="campo"><span>Contraseña</span>
              <input className="input" type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} required />
            </label>
            {error && <div className="error">{error}</div>}
            <button className="btn primario grande bloque" disabled={cargando}>{cargando ? 'Entrando…' : 'Iniciar sesión'}</button>
          </form>
        </div>
        <p className="xs muted" style={{ textAlign: 'center', marginTop: 14 }}>¿Olvidaste tu contraseña? Pide a Administración (Danna o Jennifer) que la restablezca.</p>
      </div>
    </div>
  );
}
