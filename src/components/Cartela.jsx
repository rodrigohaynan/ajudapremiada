import { Link } from 'react-router-dom'
import { money } from './CampaignCard'

const CELLS = 40

// Distribuição estável (sem aleatoriedade a cada render) das marcações da cartela.
const seeded = (seed, i) => {
  let t = (seed + Math.imul(i + 1, 0x9e3779b9)) >>> 0
  t = Math.imul(t ^ (t >>> 15), t | 1)
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296
}
const seedOf = text => [...String(text || 'ajude')].reduce((acc, ch) => (acc * 31 + ch.charCodeAt(0)) % 100000, 7)

const dateBR = value => value ? new Intl.DateTimeFormat('pt-BR').format(new Date(`${value}T12:00:00`)) : null

/** Cartela de rifa ilustrativa, montada com os dados reais de uma campanha. */
export default function Cartela({ campaign: c }) {
  const quantity = Math.max(1, Number(c?.quantity) || 100)
  const unavailable = Math.min(quantity, Math.max(0, Number(c?.unavailable ?? c?.sold ?? 0)))
  const ratio = unavailable / quantity
  const seed = seedOf(c?.slug)
  const taken = Array.from({ length: CELLS }, (_, i) => seeded(seed, i) < ratio)
  const suggestion = taken.findIndex((t, i) => !t && i > 12)
  let order = 0

  const body = <>
    <div className="cartelaHead">
      <span>Cartela</span>
      <strong>{c?.title || 'Sua campanha aqui'}</strong>
      {c?.prizes?.[0] && <em>Prêmio: {c.prizes[0]}</em>}
    </div>
    <ol className="cartelaGrid" aria-hidden="true">
      {taken.map((isTaken, i) => {
        const cls = isTaken ? 'taken' : i === suggestion ? 'pick' : ''
        const style = isTaken ? { '--d': `${(order++) * 70}ms` } : undefined
        return <li key={i} className={cls} style={style}>{String(i + 1).padStart(2, '0')}</li>
      })}
    </ol>
    <div className="cartelaStub">
      <div><b>{money(c?.price || 10)}</b><small>por número</small></div>
      <div><b>{c?.drawType === 'date' && dateBR(c?.drawDate) ? dateBR(c.drawDate) : 'Ao completar'}</b><small>sorteio</small></div>
      <div><b>{quantity - unavailable}</b><small>números livres</small></div>
    </div>
  </>

  return c?.slug
    ? <Link className="cartela" to={`/campanha/${c.slug}`} aria-label={`Ver campanha ${c.title}`}>{body}</Link>
    : <div className="cartela">{body}</div>
}
