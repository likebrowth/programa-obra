import { useState } from 'react';
import { api } from '../../api.js';
import { useSesion } from '../../sesion.jsx';
import { useCarga, Cargando, Modal, fmtFechaHora } from '../../components/ui.jsx';
import Icon from '../../components/Icon.jsx';

export default function Contratistas() {
  const { avisar } = useSesion();
  const { data, recargar } = useCarga('/api/usuarios');
  const [nuevo, setNuevo] = useState(false);
  const [pass, setPass] = useState(null);
  if (!data) return <Cargando />;
  const cont = data.filter((u) => u.rol === 'contratista');
  const admins = data.filter((u) => u.rol === 'admin');

  const toggle = async (u) => {
    try { await api(`/api/usuarios/${u.id}`, { method: 'PATCH', body: { activo: !u.activo } }); recargar(); avisar(u.activo ? 'Cuenta desactivada' : 'Cuenta activada'); } catch (e) { avisar(e.message, true); }
  };

  return (
    <div>
      <div className="pagehead">
        <div><div className="eyebrow">Usuarios</div><h1>Contratistas</h1></div>
        <div className="spacer" />
        <button className="btn negro" onClick={() => setNuevo(true)}><Icon n="mas" s={16} />Nuevo contratista</button>
      </div>
      <div className="card tabla-wrap">
        <table className="tabla">
          <thead><tr><th>Nombre</th><th>Usuario</th><th>Teléfono</th><th>Viviendas</th><th>Último acceso</th><th>Estado</th><th></th></tr></thead>
          <tbody>
            {cont.length === 0 && <tr><td colSpan="7" className="empty">Aún no hay contratistas.</td></tr>}
            {cont.map((u) => (
              <tr key={u.id}>
                <td className="bold">{u.nombre}</td><td>{u.email}</td><td>{u.telefono || '—'}</td><td>{u.viviendas}</td>
                <td className="small">{fmtFechaHora(u.ultimo_acceso)}</td>
                <td><span className={`badge ${u.activo ? 'verde' : 'gris'}`}>{u.activo ? 'Activo' : 'Inactivo'}</span></td>
                <td className="row" style={{ flexWrap: 'nowrap' }}>
                  <button className="btn fantasma chico" onClick={() => setPass(u)}>Contraseña</button>
                  <button className="btn fantasma chico" onClick={() => toggle(u)}>{u.activo ? 'Desactivar' : 'Activar'}</button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <h3 style={{ margin: '24px 0 10px' }}>Administración</h3>
      <div className="row">
        {admins.map((a) => <span key={a.id} className="chip"><b>{a.nombre}</b> · {a.email}</span>)}
        <span className="xs muted">Rol de Administración exclusivo de Danna y Jennifer.</span>
      </div>
      {nuevo && <NuevoContratista onClose={() => setNuevo(false)} onListo={() => { setNuevo(false); recargar(); avisar('Contratista creado'); }} />}
      {pass && <CambiarPass u={pass} onClose={() => setPass(null)} onListo={() => { setPass(null); avisar('Contraseña actualizada'); }} />}
    </div>
  );
}

const generar = () => `C10x-${Math.random().toString(36).slice(2, 6)}${Math.floor(1000 + Math.random() * 9000)}`;

function NuevoContratista({ onClose, onListo }) {
  const [f, setF] = useState({ nombre: '', email: '', telefono: '', password: generar() });
  const [error, setError] = useState('');
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });
  return (
    <Modal titulo="Nuevo contratista" onClose={onClose}>
      <form className="stack" onSubmit={async (e) => { e.preventDefault(); try { await api('/api/usuarios', { method: 'POST', body: f }); onListo(); } catch (err) { setError(err.message); } }}>
        <label className="campo"><span>Nombre <span className="req">*</span></span><input className="input" value={f.nombre} onChange={set('nombre')} required /></label>
        <label className="campo"><span>Usuario / correo <span className="req">*</span></span><input className="input" value={f.email} onChange={set('email')} required autoCapitalize="none" placeholder="nombre@casas10x.com" /></label>
        <label className="campo"><span>Teléfono</span><input className="input" value={f.telefono} onChange={set('telefono')} inputMode="tel" /></label>
        <label className="campo"><span>Contraseña inicial <span className="req">*</span></span><input className="input" value={f.password} onChange={set('password')} required minLength={8} /></label>
        <div className="aviso azul small">Comparte el usuario y la contraseña con el contratista. Podrá cambiarla desde su Perfil.</div>
        {error && <div className="error">{error}</div>}
        <div className="row" style={{ justifyContent: 'flex-end' }}><button type="button" className="btn fantasma" onClick={onClose}>Cancelar</button><button className="btn primario">Crear cuenta</button></div>
      </form>
    </Modal>
  );
}

function CambiarPass({ u, onClose, onListo }) {
  const [p, setP] = useState(generar());
  const [error, setError] = useState('');
  return (
    <Modal titulo={`Restablecer contraseña · ${u.nombre}`} onClose={onClose}>
      <form className="stack" onSubmit={async (e) => { e.preventDefault(); try { await api(`/api/usuarios/${u.id}`, { method: 'PATCH', body: { password: p } }); onListo(); } catch (err) { setError(err.message); } }}>
        <label className="campo"><span>Nueva contraseña</span><input className="input" value={p} onChange={(e) => setP(e.target.value)} minLength={8} required /></label>
        <div className="xs muted">Se cerrarán las sesiones abiertas de este usuario.</div>
        {error && <div className="error">{error}</div>}
        <div className="row" style={{ justifyContent: 'flex-end' }}><button type="button" className="btn fantasma" onClick={onClose}>Cancelar</button><button className="btn primario">Guardar</button></div>
      </form>
    </Modal>
  );
}
