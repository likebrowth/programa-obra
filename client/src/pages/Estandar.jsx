import { ESTANDAR_OBRA } from '@shared/catalogo.js';

export default function Estandar() {
  return (
    <div style={{ maxWidth: 860 }}>
      <div className="pagehead"><div><div className="eyebrow">Guía de consulta</div><h1>Estándar de Obra por Vivienda</h1></div></div>
      <div className="guia" style={{ marginBottom: 14 }}>
        <div className="g1">Elementos de cambio obligatorio en todas las casas</div>
        <div className="g2">Revisa esta lista antes de llenar tu Pre-entrega / Cierre.</div>
      </div>
      <div className="card pad"><ul className="estandar-list">{ESTANDAR_OBRA.map((x) => <li key={x}>{x}</li>)}</ul></div>
    </div>
  );
}
