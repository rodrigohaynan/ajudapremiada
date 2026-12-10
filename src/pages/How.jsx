import { Link } from 'react-router-dom'

const participant = [
  ['Escolha a campanha', 'Pesquise por causa, prêmio ou cidade. Na página da campanha você vê quem organiza, o prêmio e a regra do sorteio.'],
  ['Reserve seus números', 'Toque nos números livres e informe nome, celular e e-mail. Não é preciso criar conta. A reserva vale por 30 minutos.'],
  ['Pague por Pix e envie o comprovante', 'Logo após a reserva aparece um código Pix com o valor já preenchido, para pagar direto ao organizador. Enviando o comprovante dentro do prazo, seus números ficam guardados por até 3 dias enquanto o pagamento é conferido.'],
  ['Acompanhe o resultado', 'Guarde o link privado da reserva. Se criar uma conta, todas as suas participações ficam reunidas no painel.'],
]

const organizer = [
  ['Conte a causa', 'Título, categoria, cidade, descrição e uma imagem de capa.'],
  ['Defina prêmios e números', 'Um ou mais prêmios, de 10 a 5.000 números e o valor de cada um.'],
  ['Escolha a regra do sorteio', 'Em uma data definida ou quando todos os números forem preenchidos.'],
  ['Informe seu Pix e publique', 'O dinheiro entra direto na sua conta. Em Gerenciar números você confere os comprovantes, marca pagamentos achados no extrato e registra vendas feitas fora do site.'],
]

export default function How() {
  return <main className="shell page howPage">
    <div className="pageTitle">
      <h1>Como funciona</h1>
      <p>O Ajude e Ganhe organiza campanhas solidárias com números: quem participa ajuda uma causa e concorre a prêmios; quem organiza recebe direto por Pix.</p>
    </div>

    <div className="howCols">
      <section>
        <h2>Para quem participa</h2>
        <ol className="howSteps">{participant.map(([t, p]) => <li key={t}><h3>{t}</h3><p>{p}</p></li>)}</ol>
        <Link className="btn primary" to="/explorar">Ver campanhas abertas</Link>
      </section>
      <section>
        <h2>Para quem organiza</h2>
        <ol className="howSteps">{organizer.map(([t, p]) => <li key={t}><h3>{t}</h3><p>{p}</p></li>)}</ol>
        <Link className="btn ghost" to="/criar">Criar campanha</Link>
      </section>
    </div>

    <aside className="howNote">
      <h2>Transparência e responsabilidades</h2>
      <p>A página de cada campanha mostra a causa, o prêmio, o organizador, a regra do sorteio e quais números já foram reservados. Os pagamentos vão direto ao organizador; o Ajude e Ganhe não guarda valores nem realiza sorteios. O organizador responde pelas informações, pelo prêmio, pelas autorizações aplicáveis e pela divulgação do resultado.</p>
    </aside>
  </main>
}
