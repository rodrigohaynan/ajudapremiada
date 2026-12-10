import { Link } from 'react-router-dom'

export const money = value => new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(Number(value || 0))

export default function CampaignCard({ campaign: c, preview = false }) {
  const quantity = Math.max(0, Number(c.quantity) || 0)
  const unavailable = Math.min(quantity, Math.max(0, Number(c.unavailable ?? c.sold ?? 0)))
  const available = quantity - unavailable
  const pct = quantity ? Math.round(unavailable / quantity * 100) : 0

  // Na criação, o cartão é só uma prévia: não navega para lugar nenhum.
  const Box = preview ? 'div' : Link
  const boxProps = preview ? { className: 'card cardPreview', 'aria-hidden': true } : { className: 'card', to: `/campanha/${c.slug}` }
  return <Box {...boxProps}>
    <div className={`cover ${c.coverImage ? 'withImage' : ''}`} style={{ '--accent': c.accent || '#0b6b4f' }}>
      {c.coverImage ? <><img className="coverBg" src={c.coverImage} alt="" aria-hidden="true" loading="lazy" /><img src={c.coverImage} alt="" loading="lazy" /></> : <span aria-hidden="true">{c.emoji || '🎁'}</span>}
      <div className="badges"><i>{c.category}</i>{c.verified && <i className="ok">Verificada</i>}</div>
    </div>
    <div className="cardbody">
      <small className="where">{c.city}/{c.state}</small>
      <h3>{c.title}</h3>
      <p className="by">por {c.organizer}</p>
      <p className="prizeLine"><span>Prêmio</span>{c.prizes?.[0] || 'Prêmio da campanha'}</p>
    </div>
    <div className="stub">
      <div className="stubPrice"><b>{money(c.price)}</b><small>por número</small></div>
      <div className="stubFill">
        <div className="progress" role="progressbar" aria-label="Números já reservados" aria-valuenow={unavailable} aria-valuemin={0} aria-valuemax={quantity}><i style={{ width: `${pct}%` }} /></div>
        <small>{available} de {quantity} livres</small>
      </div>
    </div>
  </Box>
}
