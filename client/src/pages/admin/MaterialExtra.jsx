import { useState } from 'react';
import { useCarga, Cargando } from '../../components/ui.jsx';
import { MaterialAdmin } from './ExpedienteAdmin.jsx';
import { ESTATUS_MATERIAL } from '@shared/catalogo.js';

export default function MaterialExtra() {
  const [estatus, setEstatus] = useState('pendiente');
  const { data, recargar } = useCarga(`/api/material${estatus ? `?estatus=${estatus}` : ''}`);
  return (
    <div>
      <div className="pagehead">
        <div><div className="eyebrow">Bandeja de administración</div><h1>Material Extra</h1></div>
        <div className="spacer" />
        <div className="tabs" style={{ border: 0 }}>
          {[['pendiente', 'Pendientes'], ['aprobado', 'Aprobadas'], ['entregado', 'Entregadas'], ['rechazado', 'Rechazadas'], ['', 'Todas']].map(([k, t]) => (
            <button key={k} className={estatus === k ? 'active' : ''} onClick={() => setEstatus(k)}>{t}</button>
          ))}
        </div>
      </div>
      <p className="small muted" style={{ marginTop: -6 }}>Solicitudes de todas las viviendas donde el contratista marcó Sí en material extra. Estatus: {Object.values(ESTATUS_MATERIAL).join(' · ')}.</p>
      {!data ? <Cargando /> : <MaterialAdmin material={data} onCambio={recargar} mostrarVivienda />}
    </div>
  );
}
