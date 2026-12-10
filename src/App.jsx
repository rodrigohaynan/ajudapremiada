import { useLayoutEffect } from 'react'
import { Route, Routes, useLocation } from 'react-router-dom'
import Layout from './components/Layout'
import Home from './pages/Home'
import Explore from './pages/Explore'
import Campaign from './pages/Campaign'
import Auth from './pages/Auth'
import ResetPassword from './pages/ResetPassword'
import Create from './pages/Create'
import Dashboard from './pages/Dashboard'
import How from './pages/How'
import ManageNumbers from './pages/ManageNumbers'
import Admin from './pages/Admin'

function ScrollToTopOnNavigation(){
  const { pathname } = useLocation()

  useLayoutEffect(() => {
    // React Router mantém a rolagem ao trocar páginas por links internos.
    // O hash é ignorado para não interferir no link privado de reservas.
    window.scrollTo(0, 0)
    document.documentElement.scrollTop = 0
  }, [pathname])

  return null
}

export default function App(){
  return <>
    <ScrollToTopOnNavigation/>
    <Routes>
    <Route path="/entrar" element={<Auth/>}/>
    <Route path="/redefinir-senha" element={<ResetPassword/>}/>
    <Route element={<Layout/>}>
      <Route path="/" element={<Home/>}/>
      <Route path="/explorar" element={<Explore/>}/>
      <Route path="/campanha/:slug" element={<Campaign/>}/>
      <Route path="/criar" element={<Create/>}/>
      <Route path="/campanha/:slug/editar" element={<Create/>}/>
      <Route path="/campanha/:slug/numeros" element={<ManageNumbers/>}/>
      <Route path="/painel" element={<Dashboard/>}/>
      <Route path="/admin" element={<Admin/>}/>
      <Route path="/como-funciona" element={<How/>}/>
      <Route path="*" element={<main className="shell page"><div className="empty"><b>404</b><h1>Página não encontrada</h1></div></main>}/>
    </Route>
    </Routes>
  </>
}
