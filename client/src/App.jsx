import { Navigate, Route, Routes } from 'react-router-dom';
import { useSesion } from './sesion.jsx';
import Layout from './components/Layout.jsx';
import Login from './pages/Login.jsx';
import Proyectos from './pages/admin/Proyectos.jsx';
import Panel from './pages/admin/Panel.jsx';
import MaterialExtra from './pages/admin/MaterialExtra.jsx';
import Contratistas from './pages/admin/Contratistas.jsx';
import ExpedientesPdf from './pages/admin/ExpedientesPdf.jsx';
import MisProyectos from './pages/contratista/MisProyectos.jsx';
import Proyecto from './pages/contratista/Proyecto.jsx';
import Formulario from './pages/contratista/Formulario.jsx';
import Estandar from './pages/Estandar.jsx';
import Avisos from './pages/Avisos.jsx';
import Perfil from './pages/Perfil.jsx';

export default function App() {
  const { user } = useSesion();
  if (user === undefined) return <div className="empty">Cargando…</div>;
  if (!user) {
    return (
      <Routes>
        <Route path="*" element={<Login />} />
      </Routes>
    );
  }
  if (user.rol === 'admin') {
    return (
      <Layout>
        <Routes>
          <Route path="/admin/proyectos" element={<Proyectos />} />
          <Route path="/admin/proyectos/:id" element={<Proyectos />} />
          <Route path="/admin/panel" element={<Panel />} />
          <Route path="/admin/material" element={<MaterialExtra />} />
          <Route path="/admin/contratistas" element={<Contratistas />} />
          <Route path="/admin/expedientes" element={<ExpedientesPdf />} />
          <Route path="/avisos" element={<Avisos />} />
          <Route path="/perfil" element={<Perfil />} />
          <Route path="*" element={<Navigate to="/admin/proyectos" replace />} />
        </Routes>
      </Layout>
    );
  }
  return (
    <Layout>
      <Routes>
        <Route path="/proyectos" element={<MisProyectos />} />
        <Route path="/proyectos/:id" element={<Proyecto />} />
        <Route path="/proyectos/:id/:tipo" element={<Formulario />} />
        <Route path="/estandar" element={<Estandar />} />
        <Route path="/avisos" element={<Avisos />} />
        <Route path="/perfil" element={<Perfil />} />
        <Route path="*" element={<Navigate to="/proyectos" replace />} />
      </Routes>
    </Layout>
  );
}
