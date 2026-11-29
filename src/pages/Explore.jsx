import { useEffect, useMemo, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { categories } from '../data/mockCampaigns'
import { dataService } from '../services/dataService'
import CampaignCard from '../components/CampaignCard'

const norm = value => String(value || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '')

export default function Explore() {
  const [params] = useSearchParams()
  const [items, setItems] = useState([])
  const [q, setQ] = useState(params.get('q') || '')
  const [cat, setCat] = useState(params.get('categoria') || 'Todas')
  const [city, setCity] = useState('')
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  useEffect(() => {
    setQ(params.get('q') || '')
    const fromUrl = params.get('categoria')
    setCat(fromUrl && categories.includes(fromUrl) ? fromUrl : 'Todas')
  }, [params])

  useEffect(() => {
    let active = true
    dataService.listCampaigns()
      .then(list => { if (active) setItems(list) })
      .catch(() => { if (active) setError('Não foi possível carregar as campanhas. Atualize a página.') })
      .finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [])

  const cities = useMemo(() => [...new Set(items.map(i => i.city).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'pt-BR')), [items])
  const filtered = useMemo(() => items.filter(c => {
    const text = norm(`${c.title} ${c.cause} ${c.city} ${c.prizes?.join(' ')}`)
    return (!q || text.includes(norm(q.trim()))) && (cat === 'Todas' || c.category === cat) && (!city || c.city === city)
  }), [items, q, cat, city])

  const clear = () => { setQ(''); setCat('Todas'); setCity('') }

  return <main className="shell page">
    <div className="pageTitle">
      <h1>Campanhas abertas</h1>
      <p>Busque por causa, prêmio ou cidade e escolha onde quer ajudar.</p>
    </div>
    <div className="filters" role="search">
      <label><span className="srOnly">Buscar</span><input value={q} onChange={e => setQ(e.target.value)} placeholder="Buscar campanha, causa ou prêmio" /></label>
      <label><span className="srOnly">Categoria</span><select value={cat} onChange={e => setCat(e.target.value)}>{categories.map(x => <option key={x} value={x}>{x === 'Todas' ? 'Todas as categorias' : x}</option>)}</select></label>
      <label><span className="srOnly">Cidade</span><select value={city} onChange={e => setCity(e.target.value)}><option value="">Todas as cidades</option>{cities.map(x => <option key={x}>{x}</option>)}</select></label>
    </div>
    {error && <div className="error" role="alert">{error}</div>}
    <p className="resultline" aria-live="polite">{loading ? 'Carregando campanhas…' : `${filtered.length} ${filtered.length === 1 ? 'campanha encontrada' : 'campanhas encontradas'}`}</p>
    <div className="grid">{filtered.map(c => <CampaignCard key={c.id} campaign={c} />)}</div>
    {!loading && !error && !filtered.length && <div className="empty">
      <h2>Nenhuma campanha com esses filtros</h2>
      <p>Tente outra palavra, categoria ou cidade.</p>
      <button type="button" className="btn ghost" onClick={clear}>Limpar filtros</button>
    </div>}
  </main>
}
