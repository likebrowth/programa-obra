import { NavLink, useLocation } from 'react-router-dom';
import { useEffect, useState } from 'react';
import { useSesion } from '../sesion.jsx';
import { api } from '../api.js';
import { reintentarPendientes } from '../fotosCola.js';
import Icon from './Icon.jsx';

export const iniciales = (n = '') => n.split(/\s+/).filter(Boolean).slice(0, 2).map((x) => x[0]).join('').toUpperCase();

export default function Layout({ children }) {
  const { user, logout, avisar } = useSesion();
  const [noLeidas, setNoLeidas] = useState(0);
  const loc = useLocation();
  const admin = user.rol === 'admin';

  useEffect(() => {
    const cargar = () => api('/api/notificaciones').then((r) => setNoLeidas(r.noLeidas)).catch(() => {});
    cargar();
    const t = setInterval(cargar, 60000);
    return () => clearInterval(t);
  }, [loc.pathname]);

  useEffect(() => {
    if (admin) return undefined;
    const subir = async () => {
      const n = await reintentarPendientes();
      if (n) { avisar(`${n} foto(s) pendiente(s) se subieron correctamente`); window.dispatchEvent(new Event('c10x:fotos-subidas')); }
    };
    subir();
    window.addEventListener('online', subir);
    const t = setInterval(subir, 45000);
    return () => { window.removeEventListener('online', subir); clearInterval(t); };
  }, [admin, avisar]);

  const links = admin
    ? [
      ['/admin/proyectos', 'casa', 'Proyectos'],
      ['/admin/panel', 'panel', 'Alertas y reportes'],
      ['/admin/expedientes', 'doc', 'Expedientes PDF'],
      ['/admin/material', 'caja', 'Material Extra'],
      ['/admin/contratistas', 'users', 'Contratistas'],
      ['/avisos', 'campana', 'Avisos', noLeidas],
    ]
    : [
      ['/proyectos', 'casa', 'Mis Proyectos'],
      ['/estandar', 'lista', 'Estándar de obra'],
      ['/avisos', 'campana', 'Avisos', noLeidas],
      ['/perfil', 'user', 'Perfil'],
    ];
  const movil = admin
    ? [links[0], links[1], links[3], links[5], ['/perfil', 'user', 'Perfil']]
    : links;

  return (
    <div className="app">
      <aside className="sidebar">
        <div className="logo">
          <img src="/logo.png" alt="CASAS 10X" />
          <small>Control de obra y expedientes</small>
        </div>
        <nav className="nav">
          {links.map(([to, ic, txt, n]) => (
            <NavLink key={to} to={to}><Icon n={ic} />{txt}{n ? <span className="count">{n}</span> : null}</NavLink>
          ))}
          {admin && <NavLink to="/perfil"><Icon n="user" />Mi cuenta</NavLink>}
        </nav>
        <div className="usercard">
          <div className="who">
            <div className={`avatar ${admin ? '' : 'rojo'}`}>{iniciales(user.nombre)}</div>
            <div>
              <div className="bold small">{user.nombre}</div>
              <div className="rol">{admin ? 'Admin' : 'Contratista'}</div>
            </div>
          </div>
          <div className="xs muted" style={{ marginTop: 8, borderTop: '1px solid var(--gris-200)', paddingTop: 8 }}>
            {admin ? 'Control exclusivo de Danna y Jennifer' : 'Solo ves tus proyectos asignados'}
          </div>
          <button className="btn fantasma chico bloque" style={{ marginTop: 10 }} onClick={logout}><Icon n="salir" s={15} />Cerrar sesión</button>
        </div>
      </aside>
      <div style={{ flex: 1, minWidth: 0 }}>
        <header className="topbar">
          <img src="/logo.png" alt="CASAS 10X" />
          <div className="who">{user.nombre}<small>{admin ? 'Admin' : 'Contratista'}</small></div>
          <div className={`avatar ${admin ? '' : 'rojo'}`}>{iniciales(user.nombre)}</div>
        </header>
        <main className="main">{children}</main>
      </div>
      <nav className="bottomnav">
        {movil.map(([to, ic, txt, n]) => (
          <NavLink key={to} to={to}><Icon n={ic} s={22} />{txt.replace('Estándar de obra', 'Estándar').replace('Alertas y reportes', 'Alertas')}{n ? <span className="dot">{n}</span> : null}</NavLink>
        ))}
      </nav>
    </div>
  );
}
