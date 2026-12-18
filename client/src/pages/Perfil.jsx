import { useState } from 'react';
import { api } from '../api.js';
import { useSesion } from '../sesion.jsx';
import Icon from '../components/Icon.jsx';

export default function Perfil() {
  const { user, logout, avisar } = useSesion();
  const [f, setF] = useState({ actual: '', nueva: '', confirmar: '' });
  const [error, setError] = useState('');
  const guardar = async (e) => {
    e.preventDefault(); setError('');
    if (f.nueva !== f.confirmar) return setError('Las contraseñas no coinciden');
    try { await api('/api/auth/cambiar-password', { method: 'POST', body: f }); setF({ actual: '', nueva: '', confirmar: '' }); avisar('Contraseña actualizada'); } catch (err) { setError(err.message); }
  };
  return (
    <div style={{ maxWidth: 520 }}>
      <div className="pagehead"><div><div className="eyebrow">Cuenta</div><h1>Perfil</h1></div></div>
      <div className="card pad stack">
        <div><b>{user.nombre}</b><div className="small muted">{user.email} · {user.rol === 'admin' ? 'Administración' : 'Contratista'}</div></div>
        <form className="stack" onSubmit={guardar}>
          <h3>Cambiar contraseña</h3>
          <input className="input" type="password" placeholder="Contraseña actual" value={f.actual} onChange={(e) => setF({ ...f, actual: e.target.value })} required autoComplete="current-password" />
          <input className="input" type="password" placeholder="Nueva contraseña (mín. 8)" value={f.nueva} onChange={(e) => setF({ ...f, nueva: e.target.value })} required minLength={8} autoComplete="new-password" />
          <input className="input" type="password" placeholder="Confirmar nueva contraseña" value={f.confirmar} onChange={(e) => setF({ ...f, confirmar: e.target.value })} required autoComplete="new-password" />
          {error && <div className="error">{error}</div>}
          <button className="btn negro">Guardar contraseña</button>
        </form>
        <button className="btn fantasma" onClick={logout}><Icon n="salir" s={16} />Cerrar sesión</button>
      </div>
    </div>
  );
}
