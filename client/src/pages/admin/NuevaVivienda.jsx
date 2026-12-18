import { useState } from 'react';
import { api } from '../../api.js';
import { Modal } from '../../components/ui.jsx';
import { ESTATUS, ESTATUS_POR_TIPO, TIPOS_OBRA } from '@shared/catalogo.js';

export default function NuevaVivienda({ contratistas, onClose, onCreada }) {
  const [f, setF] = useState({ domicilio: '', colonia: '', contratista_id: '', tipo_obra: 'completa', observaciones_especiales: '', estatus: 'en_programacion', fecha_inicio: '', fecha_termino: '' });
  const [error, setError] = useState('');
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });
  const guardar = async (e) => {
    e.preventDefault();
    try { onCreada(await api('/api/viviendas', { method: 'POST', body: f })); } catch (err) { setError(err.message); }
  };
  return (
    <Modal titulo="Nueva vivienda (expediente)" onClose={onClose}>
      <form className="stack" onSubmit={guardar}>
        <label className="campo"><span>Domicilio <span className="req">*</span> <span className="xs muted">(identificador único)</span></span>
          <input className="input" value={f.domicilio} onChange={set('domicilio')} required placeholder="Ej. Asiria Sur 17A" /></label>
        <label className="campo"><span>Colonia</span><input className="input" value={f.colonia} onChange={set('colonia')} /></label>
        <label className="campo"><span>Contratista asignado</span>
          <select className="input" value={f.contratista_id} onChange={set('contratista_id')}>
            <option value="">Sin asignar</option>
            {contratistas.filter((c) => c.activo).map((c) => <option key={c.id} value={c.id}>{c.nombre} ({c.email})</option>)}
          </select></label>
        <div className="grid2">
          <label className="campo"><span>Tipo de obra <span className="req">*</span></span>
            <select className="input" value={f.tipo_obra} onChange={(e) => setF({ ...f, tipo_obra: e.target.value, estatus: 'en_programacion' })}>
              {Object.entries(TIPOS_OBRA).map(([k, t]) => <option key={k} value={k}>{t}</option>)}
            </select></label>
          <label className="campo"><span>Estatus de obra</span>
            <select className="input" value={f.estatus} onChange={set('estatus')}>
              {ESTATUS_POR_TIPO[f.tipo_obra].map((k) => <option key={k} value={k}>{ESTATUS[k]}</option>)}
            </select></label>
          <label className="campo"><span>Fecha de inicio</span><input type="date" className="input" value={f.fecha_inicio} onChange={set('fecha_inicio')} /></label>
          <label className="campo"><span>Fecha de término</span><input type="date" className="input" value={f.fecha_termino} onChange={set('fecha_termino')} /></label>
        </div>
        <label className="campo"><span>Observaciones especiales</span>
          <input className="input" value={f.observaciones_especiales} onChange={set('observaciones_especiales')} placeholder="Ej. recámara extra, banqueta, casa quemada" /></label>
        {error && <div className="error">{error}</div>}
        <div className="row" style={{ justifyContent: 'flex-end' }}>
          <button type="button" className="btn fantasma" onClick={onClose}>Cancelar</button>
          <button className="btn primario">Dar de alta</button>
        </div>
      </form>
    </Modal>
  );
}
