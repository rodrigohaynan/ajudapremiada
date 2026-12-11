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
  const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`
  const statusNote = [o.campaigns_paused ? plural(o.campaigns_paused, 'pausada', 'pausadas') : '', o.campaigns_archived ? plural(o.campaigns_archived, 'arquivada', 'arquivadas') : ''].filter(Boolean).join(', ')

  return <main className="shell page adminPage">
    <div className="adminHead">
      <div>
        <h1>Administração</h1>
        <p>Campanhas e cadastros do site</p>
      </div>
      <button type="button" className="btn ghost adminReload" onClick={() => { setLoading(false); load() }}>Atualizar</button>
    </div>

    <div className="adminStats">
      <article><small>Recebido</small><b>{money(o.paid_amount)}</b><span>{plural(o.paid_numbers || 0, 'número pago', 'números pagos')}</span></article>
      <article><small>Campanhas ativas</small><b>{o.campaigns_active || 0}</b><span>{statusNote || 'nenhuma pausada'}</span></article>
      <article><small>Reservas abertas</small><b>{o.open_reservations || 0}</b><span>{o.proofs_waiting ? plural(o.proofs_waiting, 'com comprovante', 'com comprovante') : 'nenhum comprovante'}</span></article>
      <article><small>Cadastros</small><b>{o.users || 0}</b><span>{o.users_last_7d ? `+${o.users_last_7d} nesta semana` : 'nenhum nesta semana'}</span></article>
    </div>

    {notice && <div className="success" role="status">{notice}</div>}
    {error && <div className="error" role="alert">{error}</div>}

    <div className="adminSwitch" role="tablist" aria-label="Seção">
      <button type="button" role="tab" aria-selected={tab === 'campaigns'} className={tab === 'campaigns' ? 'active' : ''} onClick={() => setTab('campaigns')}>Campanhas <b>{campaigns.length}</b></button>
      <button type="button" role="tab" aria-selected={tab === 'users'} className={tab === 'users' ? 'active' : ''} onClick={() => setTab('users')}>Cadastros <b>{users.length}</b></button>
    </div>

    <div className="adminTools">
      <label><span className="srOnly">Buscar</span>
        <input value={q} onChange={e => setQ(e.target.value)} inputMode="search"
          placeholder={tab === 'campaigns' ? 'Buscar campanha, pessoa ou cidade' : 'Buscar nome, e-mail ou celular'} />
      </label>
      {tab === 'campaigns' && <div className="adminFilters" role="tablist" aria-label="Situação">
        {FILTERS.map(([key, label]) => <button key={key} type="button" role="tab" aria-selected={filter === key}
          className={filter === key ? 'active' : ''} onClick={() => setFilter(key)}>{label} <b>{counts[key]}</b></button>)}
      </div>}
    </div>

    {tab === 'campaigns' && <section className="adminList">
      {shownCampaigns.map(c => {
        const st = STATUS[c.status] || { label: c.status, tone: 'off' }
        const pct = c.quantity ? Math.min(100, Math.round(c.paid_numbers / c.quantity * 100)) : 0
        return <article key={c.id} className={'adminCard tone-' + st.tone}>
          <div className="acTop">
            <span className="acStatus">{st.label}</span>
            {c.verified && <span className="acSeal">Verificada</span>}
            <small>criada em {day(c.created_at)}</small>
          </div>
          <h3><Link to={'/campanha/' + c.slug}>{c.title}</Link></h3>
          <p className="acWho">{c.owner_name || 'Sem nome'}<span>{c.city}/{c.state}</span></p>

          <div className="acSales">
            <div className="acMoney"><b>{money(c.paid_amount)}</b><small>recebido</small></div>
            <div className="acFill">
              <div className="progress" role="progressbar" aria-label="Números pagos" aria-valuenow={c.paid_numbers} aria-valuemin={0} aria-valuemax={c.quantity}><i style={{ width: `${pct}%` }} /></div>
              <small>{c.paid_numbers} de {c.quantity} pagos · {money(c.price)} cada</small>
            </div>
          </div>
          {c.open_reservations > 0 && <p className="acOpen">{plural(c.open_reservations, 'reserva aguardando', 'reservas aguardando')} pagamento</p>}

          {(c.owner_phone || c.owner_email) && <p className="acContact">
            {c.owner_phone && <a href={`https://wa.me/55${c.owner_phone}`} target="_blank" rel="noopener noreferrer">WhatsApp {phoneLabel(c.owner_phone)}</a>}
            {c.owner_email && <a href={`mailto:${c.owner_email}`}>{c.owner_email}</a>}
          </p>}

          <div className="acActions">
            <Link className="btn primary" to={'/campanha/' + c.slug + '/numeros'}>{c.status === 'archived' ? 'Ver reservas' : 'Gerenciar números'}</Link>
            {c.status !== 'archived' && (c.verified
              ? <button type="button" className="btn ghost" disabled={!!busy} onClick={() => act(c, 'unverify')}>Tirar selo</button>
              : c.status === 'active' && <button type="button" className="btn ghost" disabled={!!busy} onClick={() => act(c, 'verify')}>Dar selo</button>)}
            {c.status === 'paused' && <button type="button" className="btn ghost" disabled={!!busy} onClick={() => act(c, 'resume')}>Reativar</button>}
            {c.status === 'active' && <button type="button" className="btn ghost acDanger" disabled={!!busy} onClick={() => act(c, 'pause')}>Pausar</button>}
          </div>
        </article>
      })}
      {!shownCampaigns.length && <div className="empty"><h2>{q ? 'Nada encontrado com essa busca' : 'Nenhuma campanha nesta situação'}</h2></div>}
    </section>}

    {tab === 'users' && <section className="adminList">
      {shownUsers.map(u => <article key={u.id} className="adminCard userCard">
        <div className="acTop">
          {u.is_admin && <span className="acSeal">Administração</span>}
          {u.campaigns > 0 && <span className="acStatus">{plural(u.campaigns, 'campanha', 'campanhas')}</span>}
          <small>cadastro em {day(u.created_at)}</small>
        </div>
        <h3>{u.full_name || 'Sem nome'}</h3>
        <p className="acWho">Último acesso {dayTime(u.last_sign_in_at)}{u.participations > 0 && <span>{plural(u.participations, 'participação', 'participações')}</span>}</p>
        <p className="acContact">
          {u.phone && <a href={`https://wa.me/55${u.phone}`} target="_blank" rel="noopener noreferrer">WhatsApp {phoneLabel(u.phone)}</a>}
          {u.email && <a href={`mailto:${u.email}`}>{u.email}</a>}
        </p>
      </article>)}
      {!shownUsers.length && <div className="empty"><h2>Nada encontrado com essa busca</h2></div>}
    </section>}
  </main>
}
