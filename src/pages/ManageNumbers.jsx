import { useCallback, useEffect, useMemo, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'
import { dataService } from '../services/dataService'
import { money } from '../components/CampaignCard'

const pad = n => String(n).padStart(3, '0')
const when = value => value ? new Date(value).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' }) : ''
const norm = value => String(value || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '')
// Mesmo identificador que vai no código Pix gerado na reserva (ver utils/pix.js).
const pixRef = id => String(id || '').replace(/[^A-Za-z0-9]/g, '').slice(0, 25)

const STATUS = {
  pending_payment: { label: 'Aguardando pagamento', tone: 'wait' },
  proof_review: { label: 'Comprovante enviado', tone: 'proof' },
  expired: { label: 'Reserva vencida', tone: 'off' },
  paid: { label: 'Pago', tone: 'ok' },
  cancelled: { label: 'Cancelada', tone: 'off' },
  refunded: { label: 'Devolvida', tone: 'off' },
}
const FILTERS = [
  ['open', 'Aguardando', p => p.status === 'pending_payment' || p.status === 'proof_review'],
  ['expired', 'Vencidas', p => p.status === 'expired'],
  ['paid', 'Pagas', p => p.status === 'paid'],
  ['cancelled', 'Canceladas', p => p.status === 'cancelled' || p.status === 'refunded'],
  ['all', 'Todas', () => true],
]

export default function ManageNumbers() {
  const { slug } = useParams()
  const { user } = useAuth()
  const [campaign, setCampaign] = useState(null)
  const [parts, setParts] = useState([])
  const [proofs, setProofs] = useState({})
  const [numberRows, setNumberRows] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [busy, setBusy] = useState('')
  const [filter, setFilter] = useState('open')
  const [q, setQ] = useState('')
  const [saleOpen, setSaleOpen] = useState(false)

  const load = useCallback(async () => {
    setError('')
    try {
      const c = await dataService.getCampaign(slug)
      if (!c) throw new Error('Campanha não encontrada.')
      setCampaign(c)
      const [list, rows, pending] = await Promise.all([
        dataService.listCampaignParticipations(c.id),
        dataService.listNumberStatuses(c.id),
        dataService.listPendingManualReceipts().catch(() => []),
      ])
      setParts(list)
      setNumberRows(rows || [])
      setProofs(Object.fromEntries((pending || []).filter(x => x.proofUrl).map(x => [x.participation_id, x.proofUrl])))
    } catch (e) { setError(e.message || 'Não foi possível carregar a campanha.') }
    finally { setLoading(false) }
  }, [slug])

  useEffect(() => { if (user?.id) load(); else setLoading(false) }, [user?.id, load])

  const counts = useMemo(() => Object.fromEntries(FILTERS.map(([key, , test]) => [key, parts.filter(test).length])), [parts])
  const summary = useMemo(() => {
    const paid = parts.filter(p => p.status === 'paid')
    const open = parts.filter(p => p.status === 'pending_payment' || p.status === 'proof_review')
    const now = Date.now()
    const free = numberRows.filter(r => r.status === 'available' || (r.status === 'reserved' && !(Date.parse(r.reserved_until) > now))).length
    return {
      paidNumbers: paid.reduce((t, p) => t + p.numbers.length, 0),
      paidAmount: paid.reduce((t, p) => t + p.amount, 0),
      openNumbers: open.reduce((t, p) => t + p.numbers.length, 0),
      openAmount: open.reduce((t, p) => t + p.amount, 0),
      free,
    }
  }, [parts, numberRows])

  const shown = useMemo(() => {
    const test = FILTERS.find(([key]) => key === filter)?.[2] || (() => true)
    const term = norm(q.trim())
    const digits = q.replace(/\D/g, '')
    return parts.filter(test).filter(p => {
      if (!term) return true
      const money2 = p.amount.toFixed(2)
      return norm(p.name).includes(term) || norm(p.email).includes(term) ||
        (digits && (p.ddd + p.phone).includes(digits)) ||
        (digits && p.numbers.some(n => String(n) === String(Number(digits)))) ||
        money2.replace('.', ',').includes(q.trim()) || money2.includes(q.trim()) ||
        pixRef(p.id).includes(q.trim().toLowerCase())
    })
  }, [parts, filter, q])

  const act = async (p, action) => {
    const nums = p.numbers.map(n => pad(n, campaign?.quantity)).join(', ')
    const messages = {
      paid: `Você encontrou no extrato o Pix de ${money(p.amount)} de ${p.name}?\n\nOs números ${nums} serão marcados como PAGOS.`,
      extend: `Dar mais 24 horas para ${p.name} pagar os números ${nums}?`,
      release: p.status === 'paid'
        ? `Desfazer o pagamento de ${p.name} e liberar os números ${nums} para outras pessoas?`
        : `Cancelar a reserva de ${p.name} e liberar os números ${nums}?`,
    }
    if (!window.confirm(messages[action])) return
    setBusy(p.id); setError(''); setNotice('')
    try {
      await dataService.updateParticipation(p.id, action, 24)
      setNotice(action === 'paid' ? `Pagamento de ${p.name} registrado. Números ${nums} marcados como pagos.`
        : action === 'extend' ? `Reserva de ${p.name} prorrogada por 24 horas.`
          : `Números ${nums} liberados.`)
      await load()
    } catch (e) { setError(e.message) }
    finally { setBusy('') }
  }

  if (!user) return <main className="shell page"><div className="empty"><h1>Entre para gerenciar sua campanha</h1><Link className="btn primary" to="/entrar">Entrar</Link></div></main>
  if (loading) return <main className="shell page"><p className="resultline">Carregando reservas…</p></main>
  if (!campaign) return <main className="shell page"><div className="empty"><h1>{error || 'Campanha não encontrada.'}</h1><Link className="btn ghost" to="/painel">Voltar ao painel</Link></div></main>

  const archived = campaign.status === 'archived'

  return <main className="shell page adminPage manageNumbers">
    {campaign.ownerId === user.id ? <Link className="back" to="/painel">Voltar ao painel</Link> : <Link className="back" to="/admin">Voltar ao admin</Link>}
    <div className="adminHead">
      <div>
        <h1>Gerenciar números</h1>
        <p><Link to={`/campanha/${campaign.slug}`}>{campaign.title}</Link></p>
      </div>
      <button type="button" className="btn ghost adminReload" onClick={() => { setLoading(false); load() }}>Atualizar</button>
    </div>

    <div className="adminStats three">
      <article><small>Pagos</small><b>{summary.paidNumbers}</b><span>{money(summary.paidAmount)}</span></article>
      <article><small>Aguardando</small><b>{summary.openNumbers}</b><span>{money(summary.openAmount)}</span></article>
      <article><small>Livres</small><b>{summary.free}</b><span>de {campaign.quantity}</span></article>
    </div>

    {archived && <p className="archivedNotice">Campanha arquivada: somente consulta.</p>}
    {error && <div className="error" role="alert">{error}</div>}
    {notice && <div className="success" role="status">{notice}</div>}

    {!archived && <button type="button" className={'btn ' + (saleOpen ? 'ghost' : 'primary') + ' saleToggle'} onClick={() => setSaleOpen(o => !o)} aria-expanded={saleOpen}>
      {saleOpen ? 'Fechar venda manual' : 'Registrar venda manual'}
    </button>}

    {saleOpen && !archived && <ManualSale campaign={campaign} rows={numberRows}
      onDone={async msg => { setSaleOpen(false); setNotice(msg); setError(''); await load() }} />}

    <div className="adminTools">
      <label><span className="srOnly">Buscar</span>
        <input value={q} onChange={e => setQ(e.target.value)} placeholder="Buscar nome, celular ou número" inputMode="search" />
      </label>
      <div className="adminFilters" role="tablist" aria-label="Situação">
        {FILTERS.map(([key, label]) => <button key={key} type="button" role="tab" aria-selected={filter === key}
          className={filter === key ? 'active' : ''} onClick={() => setFilter(key)}>{label} <b>{counts[key]}</b></button>)}
      </div>
      <p className="manageTip">Para achar um Pix no extrato, procure pelo <b>valor exato</b> e pelo <b>nome</b>. Nas reservas feitas pelo site, o identificador também vai no código Pix.</p>
    </div>

    <section className="adminList">
      {shown.map(p => {
        const st = STATUS[p.status] || { label: p.status, tone: 'off' }
        const open = ['pending_payment', 'proof_review', 'expired'].includes(p.status)
        const phone = p.phone ? `(${p.ddd}) ${p.phone.replace(/(\d{4,5})(\d{4})$/, '$1-$2')}` : ''
        const deadline = (p.status === 'pending_payment' || p.status === 'proof_review') && p.expiresAt ? `Vale até ${when(p.expiresAt)}`
          : p.status === 'expired' && p.expiresAt ? `Venceu em ${when(p.expiresAt)}`
            : p.status === 'paid' && p.paidAt && p.origin !== 'organizer' ? `Paga em ${when(p.paidAt)}` : ''
        return <article key={p.id} className={'adminCard tone-' + st.tone}>
          <div className="acTop">
            <span className="acStatus">{st.label}</span>
            {p.origin === 'organizer' && <span className="acSeal">Venda manual</span>}
            <small>{when(p.createdAt)}</small>
          </div>
          <h3>{p.name}</h3>
          <div className="acSales">
            <div className="acMoney"><b>{money(p.amount)}</b><small>{p.numbers.length === 1 ? '1 número' : `${p.numbers.length} números`}</small></div>
            <p className="acNumbers">{p.numbers.map(n => pad(n)).join(', ')}</p>
          </div>
          {deadline && <p className={'acWho' + (p.status === 'expired' ? ' late' : '')}>{deadline}</p>}
          {p.origin !== 'organizer' && <p className="acPix">Identificador no Pix <code>{pixRef(p.id)}</code></p>}
          {(phone || p.email) && <p className="acContact">
            {phone && <a href={`https://wa.me/55${p.ddd}${p.phone}`} target="_blank" rel="noopener noreferrer">WhatsApp {phone}</a>}
            {p.email && <a href={`mailto:${p.email}`}>{p.email}</a>}
          </p>}
          {!archived && (open || p.status === 'paid' || proofs[p.id]) && <div className="acActions">
            {open && <button type="button" className="btn primary" disabled={!!busy} onClick={() => act(p, 'paid')}>Marcar como pago</button>}
            {proofs[p.id] && <a className="btn ghost" href={proofs[p.id]} target="_blank" rel="noopener noreferrer">Ver comprovante</a>}
            {open && <button type="button" className="btn ghost" disabled={!!busy} onClick={() => act(p, 'extend')}>Dar mais 24h</button>}
            {open && <button type="button" className="btn ghost acDanger" disabled={!!busy} onClick={() => act(p, 'release')}>Liberar números</button>}
            {p.status === 'paid' && <button type="button" className="btn ghost acDanger" disabled={!!busy} onClick={() => act(p, 'release')}>Desfazer pagamento</button>}
          </div>}
        </article>
      })}
      {!shown.length && <div className="empty"><h2>{q ? 'Nada encontrado com essa busca' : 'Nenhuma reserva nesta situação'}</h2></div>}
    </section>
  </main>
}

function ManualSale({ campaign, rows, onDone }) {
  const [selected, setSelected] = useState([])
  const [name, setName] = useState('')
  const [ddd, setDdd] = useState('')
  const [phone, setPhone] = useState('')
  const [email, setEmail] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const now = Date.now()
  const taken = useMemo(() => new Set(rows.filter(r => r.status === 'paid' || (r.status === 'reserved' && Date.parse(r.reserved_until) > now)).map(r => Number(r.number))), [rows, now])
  const sel = useMemo(() => new Set(selected), [selected])
  const toggle = n => setSelected(cur => cur.includes(n) ? cur.filter(x => x !== n) : [...cur, n].sort((a, b) => a - b))
  const total = selected.length * Number(campaign.price || 0)

  const submit = async e => {
    e.preventDefault()
    setError('')
    if (!selected.length) return setError('Escolha pelo menos um número livre.')
    if (name.trim().length < 2) return setError('Informe o nome do comprador.')
    setBusy(true)
    try {
      await dataService.registerSale({ campaignId: campaign.id, numbers: selected, name: name.trim(), ddd, phone, email: email.trim() })
      onDone(`Venda registrada: ${selected.length} ${selected.length === 1 ? 'número' : 'números'} de ${name.trim()}, ${money(total)}, já como pagos.`)
    } catch (err) { setError(err.message) }
    finally { setBusy(false) }
  }

  return <form className="manualSale" onSubmit={submit}>
    <h2>Registrar venda manual</h2>
    <p>Para vendas em dinheiro ou combinadas fora do site. Os números ficam marcados como pagos na hora.</p>
    <label>Nome do comprador<input value={name} onChange={e => setName(e.target.value)} maxLength={120} required /></label>
    <div className="guestPhoneRow">
      <label>DDD<input value={ddd} onChange={e => setDdd(e.target.value.replace(/\D/g, '').slice(0, 2))} inputMode="numeric" placeholder="67" /></label>
      <label>Celular (opcional)<input value={phone} onChange={e => setPhone(e.target.value.replace(/\D/g, '').slice(0, 9))} inputMode="numeric" placeholder="999999999" /></label>
    </div>
    <label>E-mail (opcional)<input type="email" value={email} onChange={e => setEmail(e.target.value)} /></label>
    <span className="fieldLabel">Números ({selected.length} {selected.length === 1 ? 'escolhido' : 'escolhidos'})</span>
    <div className="numberGrid">
      {Array.from({ length: campaign.quantity }, (_, i) => i + 1).map(n =>
        <button key={n} type="button" disabled={taken.has(n)} aria-pressed={sel.has(n)} className={sel.has(n) ? 'sel' : ''} onClick={() => toggle(n)}>
          {pad(n, campaign.quantity)}
        </button>)}
    </div>
    <div className="total"><span>Total</span><b>{money(total)}</b></div>
    {error && <div className="error" role="alert">{error}</div>}
    <button className="btn primary wide" disabled={busy || !selected.length} type="submit">
      {busy ? 'Registrando…' : `Registrar ${selected.length || ''} ${selected.length === 1 ? 'número' : 'números'} como pagos`}
    </button>
  </form>
}
