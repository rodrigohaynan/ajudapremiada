import { useCallback, useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'
import { dataService } from '../services/dataService'
import { money } from '../components/CampaignCard'

const day = value => value ? new Date(value).toLocaleDateString('pt-BR') : ''
const dayTime = value => value ? new Date(value).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' }) : 'nunca'
const fold = value => String(value || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '')
const phoneLabel = digits => digits ? `(${digits.slice(0, 2)}) ${digits.slice(2).replace(/(\d{4,5})(\d{4})$/, '$1-$2')}` : ''

const STATUS = {
  active: { label: 'Ativa', tone: 'ok' },
  paused: { label: 'Pausada', tone: 'wait' },
  archived: { label: 'Arquivada', tone: 'off' },
  draft: { label: 'Rascunho', tone: 'off' },
  closed: { label: 'Encerrada', tone: 'off' },
  drawn: { label: 'Sorteada', tone: 'off' }
}

const FILTERS = [
  ['all', 'Todas', () => true],
  ['active', 'Ativas', c => c.status === 'active'],
  ['paused', 'Pausadas', c => c.status === 'paused'],
  ['archived', 'Arquivadas', c => c.status === 'archived'],
  ['unverified', 'Sem selo', c => !c.verified && c.status === 'active']
]

const CONFIRM = {
  verify: c => `Dar o selo "Verificada" para "${c.title}"?`,
  unverify: c => `Tirar o selo "Verificada" de "${c.title}"?`,
  pause: c => `Pausar "${c.title}"? A campanha sai do ar e para de aceitar reservas até ser reativada.`,
  resume: c => `Reativar "${c.title}"? A campanha volta a aparecer e a aceitar reservas.`
}
const DONE = { verify: 'Selo "Verificada" dado.', unverify: 'Selo "Verificada" retirado.', pause: 'Campanha pausada.', resume: 'Campanha reativada.' }

export default function Admin() {
  const { user, loading: authLoading } = useAuth()
  const [tab, setTab] = useState('campaigns')
  const [overview, setOverview] = useState(null)
  const [campaigns, setCampaigns] = useState([])
  const [users, setUsers] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [busy, setBusy] = useState('')
  const [filter, setFilter] = useState('all')
  const [q, setQ] = useState('')

  const load = useCallback(async () => {
    setError('')
    try {
      const [o, c, u] = await Promise.all([dataService.adminOverview(), dataService.adminCampaigns(), dataService.adminUsers()])
      setOverview(o); setCampaigns(c); setUsers(u)
    } catch (e) { setError(e.message) }
    finally { setLoading(false) }
  }, [])

  useEffect(() => { if (user?.isAdmin) load(); else setLoading(false) }, [user?.isAdmin, load])

  const counts = useMemo(() => Object.fromEntries(FILTERS.map(([key, , test]) => [key, campaigns.filter(test).length])), [campaigns])
  const term = fold(q.trim())
  const shownCampaigns = useMemo(() => {
    const test = FILTERS.find(([key]) => key === filter)[2]
    return campaigns.filter(test).filter(c => !term ||
      [c.title, c.owner_name, c.owner_email, c.owner_phone, c.city, c.slug].some(v => fold(v).includes(term)))
  }, [campaigns, filter, term])
  const shownUsers = useMemo(() => users.filter(u => !term ||
    [u.full_name, u.email, u.phone].some(v => fold(v).includes(term))), [users, term])

  const act = async (c, action) => {
    if (!window.confirm(CONFIRM[action](c))) return
    setBusy(c.id + action); setError(''); setNotice('')
    try {
      await dataService.adminCampaignAction(c.id, action)
      setNotice(`${DONE[action]} ${c.title}`)
      await load()
    } catch (e) { setError(e.message) }
    finally { setBusy('') }
  }

  if (authLoading || (user?.isAdmin && loading)) return <main className="shell page"><p className="resultline">Carregando…</p></main>
  if (!user) return <main className="shell page"><div className="empty"><h1>Entre com a conta de administração</h1><Link className="btn primary" to="/entrar">Entrar</Link></div></main>
  if (!user.isAdmin) return <main className="shell page"><div className="empty"><h1>Esta área é exclusiva da administração.</h1><Link className="btn ghost" to="/painel">Ir para minha conta</Link></div></main>

  const o = overview || {}
  return <main className="shell page manageNumbers adminPage">
    <div className="pageTitle">
      <h1>Administração</h1>
      <p>Todas as campanhas e cadastros do Ajude e Ganhe.</p>
    </div>

    <div className="infoCards adminStats">
      <article><small>Pagamentos confirmados</small><b>{money(o.paid_amount)}</b><small>{o.paid_numbers || 0} números pagos</small></article>
      <article><small>Campanhas ativas</small><b>{o.campaigns_active || 0}</b><small>{o.campaigns_paused || 0} pausadas · {o.campaigns_archived || 0} arquivadas</small></article>
      <article><small>Reservas aguardando</small><b>{o.open_reservations || 0}</b><small>{o.proofs_waiting || 0} com comprovante</small></article>
      <article><small>Cadastros</small><b>{o.users || 0}</b><small>{o.users_last_7d || 0} nos últimos 7 dias</small></article>
    </div>

    {notice && <div className="success" role="status">{notice}</div>}
    {error && <div className="error" role="alert">{error}</div>}

    <div className="manageTools">
      <div className="chips" role="tablist" aria-label="Seção">
        <button type="button" role="tab" aria-selected={tab === 'campaigns'} className={tab === 'campaigns' ? 'active' : ''} onClick={() => setTab('campaigns')}>Campanhas <b>{campaigns.length}</b></button>
        <button type="button" role="tab" aria-selected={tab === 'users'} className={tab === 'users' ? 'active' : ''} onClick={() => setTab('users')}>Cadastros <b>{users.length}</b></button>
        <button type="button" className="adminRefresh" onClick={() => { setLoading(false); load() }}>Atualizar</button>
      </div>
      <label><span className="srOnly">Buscar</span>
        <input value={q} onChange={e => setQ(e.target.value)} inputMode="search"
          placeholder={tab === 'campaigns' ? 'Buscar por campanha, organizador, e-mail, celular ou cidade' : 'Buscar por nome, e-mail ou celular'} />
      </label>
      {tab === 'campaigns' && <div className="chips" role="tablist" aria-label="Situação">
        {FILTERS.map(([key, label]) => <button key={key} type="button" role="tab" aria-selected={filter === key}
          className={filter === key ? 'active' : ''} onClick={() => setFilter(key)}>{label} <b>{counts[key]}</b></button>)}
      </div>}
    </div>

    {tab === 'campaigns' && <section className="reservations">
      {shownCampaigns.map(c => {
        const st = STATUS[c.status] || { label: c.status, tone: 'off' }
        const sold = c.quantity ? Math.round(c.paid_numbers / c.quantity * 100) : 0
        return <article key={c.id} className={'reservation tone-' + st.tone}>
          <header>
            <h3><Link to={'/campanha/' + c.slug}>{c.title}</Link></h3>
            <span className="badge">{st.label}</span>
            {c.verified && <span className="badge plain">Verificada</span>}
          </header>
          <div className="resBody">
            <p className="resAmount">{money(c.paid_amount)}</p>
            <p><b>{c.paid_numbers}</b> de {c.quantity} números pagos ({sold}%) · {money(c.price)} cada</p>
            {(c.reserved_numbers > 0 || c.open_reservations > 0) && <p>{c.reserved_numbers} números reservados em {c.open_reservations} {c.open_reservations === 1 ? 'reserva aguardando' : 'reservas aguardando'}</p>}
            <p className="resMeta">{c.city}/{c.state} · criada em {day(c.created_at)}{c.draw_date ? ` · sorteio em ${day(c.draw_date + 'T12:00:00')}` : ''}</p>
            <p>Organizador: <b>{c.owner_name || 'Sem nome'}</b></p>
            <p className="resContact">
              {c.owner_phone && <a href={`https://wa.me/55${c.owner_phone}`} target="_blank" rel="noopener noreferrer">WhatsApp {phoneLabel(c.owner_phone)}</a>}
              {c.owner_email && <a href={`mailto:${c.owner_email}`}>{c.owner_email}</a>}
            </p>
          </div>
          <footer>
            <Link className="btn primary" to={'/campanha/' + c.slug + '/numeros'}>{c.status === 'archived' ? 'Ver reservas' : 'Gerenciar números'}</Link>
            {c.status === 'active' && !c.verified && <button type="button" className="btn ghost" disabled={!!busy} onClick={() => act(c, 'verify')}>Dar selo Verificada</button>}
            {c.verified && <button type="button" className="btn ghost" disabled={!!busy} onClick={() => act(c, 'unverify')}>Tirar selo</button>}
            {c.status === 'paused' && <button type="button" className="btn ghost" disabled={!!busy} onClick={() => act(c, 'resume')}>Reativar</button>}
            {c.status === 'active' && <button type="button" className="linkbtn danger" disabled={!!busy} onClick={() => act(c, 'pause')}>Pausar campanha</button>}
          </footer>
        </article>
      })}
      {!shownCampaigns.length && <div className="empty"><h2>{q ? 'Nada encontrado com essa busca' : 'Nenhuma campanha nesta situação'}</h2></div>}
    </section>}

    {tab === 'users' && <section className="reservations">
      {shownUsers.map(u => <article key={u.id} className={'reservation ' + (u.campaigns ? 'tone-ok' : 'tone-off')}>
        <header>
          <h3>{u.full_name || 'Sem nome'}</h3>
          {u.is_admin && <span className="badge plain">Administração</span>}
          {u.campaigns > 0 && <span className="badge">{u.campaigns} {u.campaigns === 1 ? 'campanha' : 'campanhas'}</span>}
        </header>
        <div className="resBody">
          <p className="resContact">
            {u.phone && <a href={`https://wa.me/55${u.phone}`} target="_blank" rel="noopener noreferrer">WhatsApp {phoneLabel(u.phone)}</a>}
            {u.email && <a href={`mailto:${u.email}`}>{u.email}</a>}
          </p>
          <p className="resMeta">Cadastro em {day(u.created_at)} · último acesso {dayTime(u.last_sign_in_at)}</p>
          {u.participations > 0 && <p className="resMeta">{u.participations} {u.participations === 1 ? 'participação ligada à conta' : 'participações ligadas à conta'}</p>}
        </div>
      </article>)}
      {!shownUsers.length && <div className="empty"><h2>Nada encontrado com essa busca</h2></div>}
    </section>}
  </main>
}
