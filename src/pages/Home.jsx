import { useEffect, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import CampaignCard from '../components/CampaignCard'
import Cartela from '../components/Cartela'
import { dataService } from '../services/dataService'

const quickCategories = ['Saúde', 'Animais', 'Educação', 'Esporte', 'Solidariedade']

const steps = [
  ['Escolha a campanha', 'Confira a causa, o prêmio, quem organiza e a regra do sorteio antes de participar.'],
  ['Reserve seus números', 'Sem criar conta. Os números escolhidos ficam guardados para você por 30 minutos.'],
  ['Pague por Pix', 'Copie o código Pix com o valor já preenchido e pague direto a quem organiza. Envie o comprovante pela própria página.'],
  ['Acompanhe o sorteio', 'O organizador confere o pagamento e divulga o resultado conforme a regra da campanha.'],
]

const organizerItems = [
  'Um ou mais prêmios',
  'Quantidade e valor dos números',
  'Data ou regra do sorteio',
  'Sua chave Pix para receber direto',
  'Arte pronta para o Status do WhatsApp',
]

export default function Home() {
  const [items, setItems] = useState([])
  const [loaded, setLoaded] = useState(false)
  const [q, setQ] = useState('')
  const nav = useNavigate()

  useEffect(() => {
    dataService.listCampaigns()
      .then(setItems)
      .catch(() => setItems([]))
      .finally(() => setLoaded(true))
  }, [])

  const featured = items[0]

  return <main className="homePage">
    <section className="hero">
      <div className="shell heroGrid">
        <div className="heroText">
          <h1>Escolha seu número e ajude uma causa.</h1>
          <p>Campanhas solidárias de pessoas, projetos e associações. Você reserva os números, paga por Pix direto a quem organiza e acompanha o sorteio pela página da campanha.</p>
          <form className="search" role="search" onSubmit={e => { e.preventDefault(); nav(`/explorar?q=${encodeURIComponent(q.trim())}`) }}>
            <label className="srOnly" htmlFor="home-search">Buscar campanhas</label>
            <input id="home-search" value={q} onChange={e => setQ(e.target.value)} placeholder="Causa, prêmio ou cidade" />
            <button type="submit">Buscar</button>
          </form>
          <nav className="quickCats" aria-label="Categorias">
            {quickCategories.map(cat => <Link key={cat} to={`/explorar?categoria=${encodeURIComponent(cat)}`}>{cat}</Link>)}
          </nav>
        </div>
        <div className="heroArt">
          {loaded && <Cartela campaign={featured} />}
        </div>
      </div>
    </section>

    <section className="shell section">
      <div className="heading">
        <h2>Campanhas abertas</h2>
        <Link to="/explorar">Ver todas as campanhas</Link>
      </div>
      {loaded && !items.length
        ? <div className="empty"><h3>Nenhuma campanha aberta no momento</h3><p>Que tal começar a primeira?</p><Link className="btn primary" to="/criar">Criar campanha</Link></div>
        : <div className="grid">{items.slice(0, items.length >= 6 ? 6 : 3).map(c => <CampaignCard key={c.id} campaign={c} />)}</div>}
    </section>

    <section className="howBand">
      <div className="shell">
        <div className="heading light">
          <h2>Do número ao sorteio</h2>
          <Link to="/como-funciona">Detalhes de como funciona</Link>
        </div>
        <ol className="steps">
          {steps.map(([title, text]) => <li key={title}><h3>{title}</h3><p>{text}</p></li>)}
        </ol>
      </div>
    </section>

    <section className="shell organizer">
      <div>
        <h2>Tem uma causa precisando de apoio?</h2>
        <p>Monte sua campanha em quatro etapas e compartilhe no WhatsApp. O dinheiro entra direto na sua conta, por Pix.</p>
        <Link className="btn primary big" to="/criar">Criar minha campanha</Link>
      </div>
      <ul className="organizerList" aria-label="O que você define na campanha">
        {organizerItems.map(item => <li key={item}>{item}</li>)}
      </ul>
    </section>
  </main>
}
