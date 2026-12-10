import { Link, NavLink, Outlet } from 'react-router-dom'
import { useState } from 'react'
import { useAuth } from '../context/AuthContext'

export function Logo({ light = false }) {
  return <Link to="/" className={'logo' + (light ? ' light' : '')} aria-label="Ajude e Ganhe, página inicial">
    <span className="logoMark" aria-hidden="true">♥</span>
    <span className="logoWord">Ajude <i>e</i> Ganhe</span>
  </Link>
}

export default function Layout() {
  const { user, logout } = useAuth()
  const [open, setOpen] = useState(false)

  return <>
    <a className="skip" href="#conteudo">Pular para o conteúdo</a>
    <header className="siteHeader">
      <div className="shell nav">
        <Logo />
        <button type="button" className="hamb" aria-label={open ? 'Fechar menu' : 'Abrir menu'} aria-expanded={open} aria-controls="menu-principal" onClick={() => setOpen(!open)}>
          <span /><span /><span />
        </button>
        <nav id="menu-principal" className={open ? 'open' : ''} onClick={() => setOpen(false)}>
          <NavLink to="/explorar">Explorar</NavLink>
          <NavLink to="/como-funciona">Como funciona</NavLink>
          <Link to="/criar" className="btn ghost">Criar campanha</Link>
          {user?.isAdmin && <NavLink to="/admin">Admin</NavLink>}
          {user
            ? <><Link to="/painel" className="avatar" aria-label="Minha conta">{user.name?.[0] || 'U'}</Link><button type="button" className="linkbtn" onClick={logout}>Sair</button></>
            : <Link to="/entrar" className="btn primary">Entrar</Link>}
        </nav>
      </div>
    </header>
    <div id="conteudo"><Outlet /></div>
    <footer className="siteFooter">
      <div className="shell foot">
        <div className="footBrand">
          <Logo light />
          <p>Ajudar pode transformar.</p>
        </div>
        <nav aria-label="Plataforma">
          <b>Plataforma</b>
          <Link to="/explorar">Campanhas</Link>
          <Link to="/criar">Criar campanha</Link>
          <Link to="/como-funciona">Como funciona</Link>
          <Link to="/painel">Minha conta</Link>
        </nav>
        <div className="footNote">
          <b>Importante</b>
          <p>Os pagamentos são feitos por Pix diretamente ao organizador. O Ajude e Ganhe não guarda valores nem realiza sorteios: cada organizador responde pela campanha, pelo prêmio e pela divulgação do resultado.</p>
        </div>
      </div>
    </footer>
  </>
}
