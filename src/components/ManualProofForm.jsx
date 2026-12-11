import { useState } from 'react'
import { Link } from 'react-router-dom'
import { dataService } from '../services/dataService'
import { money } from './CampaignCard'
import PixPayment from './PixPayment'

export default function ManualProofForm({reservation,user,city,onChange,onReset}){
  const [file,setFile]=useState(null)
  const [busy,setBusy]=useState(false)
  const [error,setError]=useState('')
  const [note,setNote]=useState('')
  const expired=reservation.status==='expired'||(['pending_payment','proof_review'].includes(reservation.status)&&Date.parse(reservation.expiresAt)<=Date.now())
  const pending=reservation.status==='pending_payment'&&!expired
  const inReview=reservation.status==='proof_review'&&!expired
  const confirmed=reservation.status==='paid'
  const showPix=pending&&reservation.payment?.pixKey
  const formatDate=value=>new Date(value).toLocaleString('pt-BR',{dateStyle:'short',timeStyle:'short'})
  const submit=async e=>{
    e.preventDefault()
    if(!file||busy)return
    setBusy(true);setError('');setNote('')
    try{
      const data=await dataService.submitManualProof(reservation,file)
      if(data.status==='paid'){onChange({...reservation,status:'paid'});setNote(data.message);return}
      onChange({...reservation,status:data.status,expiresAt:data.expiresAt,proofSubmittedAt:new Date().toISOString()})
      setNote('Comprovante recebido. Seus números ficam reservados por até 3 dias para avaliação do organizador.')
    }catch(err){setError(err.message||'Não foi possível enviar o comprovante.')}
    finally{setBusy(false)}
  }
  const check=async()=>{
    setBusy(true);setError('')
    try{
      const latest=await dataService.getManualReservation(reservation.id,reservation.accessToken)
      onChange({...reservation,...latest})
      setNote('Situação atualizada.')
    }catch(e){setError(e.message||'Não foi possível consultar a reserva.')}
    finally{setBusy(false)}
  }
  const copy=async()=>{
    const url=window.location.origin+window.location.pathname+
      '#reserva='+encodeURIComponent(reservation.id)+'&token='+encodeURIComponent(reservation.accessToken)
    try{
      await navigator.clipboard.writeText(url)
      setNote('Link privado da reserva copiado. Guarde-o para enviar o comprovante ou acompanhar a confirmação.')
    }catch{setNote('Copie o endereço completo do navegador para recuperar sua reserva.')}
  }
  return <div className="reservationConfirmed" role="status">
    <h3>{confirmed?'Pagamento confirmado':inReview?'Comprovante em análise':expired?'Reserva encerrada':'Números reservados'}</h3>
    <p>Números: <strong>{(reservation.numbers||[]).map(n=>String(n).padStart(3,'0')).join(', ')}</strong></p>
    <p>Total: <strong>{money(reservation.amount)}</strong></p>
    {confirmed
      ? <p className="success">O organizador confirmou o pagamento. Seus números estão registrados como pagos.</p>
      : expired
        ? <p className="paymentDisclaimer">O prazo desta reserva terminou. Os números podem ficar disponíveis para outros interessados. Se realizou um Pix, procure o organizador com o comprovante.</p>
        : inReview
          ? <p className="success">Seu comprovante foi recebido. Reserva preservada para conferência até <strong>{formatDate(reservation.expiresAt)}</strong>, por no máximo 3 dias. O pagamento ainda não foi confirmado.</p>
          : <p>Seus números ficam guardados por <strong>30 minutos</strong>, até <strong>{formatDate(reservation.expiresAt)}</strong>. Pague e envie o comprovante antes desse prazo.</p>
    }
    {showPix&&<PixPayment pixKey={reservation.payment.pixKey} pixHolder={reservation.payment.pixHolder}
      city={city} amount={reservation.amount} reference={reservation.id} />}
    {pending&&<form className="manualProofUpload" onSubmit={submit}>
      <label>Enviar comprovante de pagamento
        <input type="file" accept="image/jpeg,image/png,image/webp,application/pdf" required
          onChange={e=>setFile(e.target.files?.[0]||null)} />
      </label>
      <small>Imagem JPG, PNG, WEBP ou arquivo PDF, até 5 MB. Ao enviar dentro de 30 minutos, a reserva passa a durar até 3 dias enquanto o organizador confere.</small>
      <button className="btn primary wide" disabled={!file||busy} type="submit">
        {busy?'Enviando comprovante…':'Enviar comprovante e preservar números'}
      </button>
    </form>}
    {!confirmed&&!expired&&<p className="paymentDisclaimer"><strong>Importante:</strong> enviar um comprovante não confirma o pagamento. A confirmação depende do organizador verificar o recebimento dos valores.</p>}
    <div className="manualProofActions">
      <button type="button" className="btn ghost" onClick={copy}>Copiar link privado</button>
      <button type="button" className="btn ghost" disabled={busy} onClick={check}>Atualizar situação</button>
    </div>
    <small>O link privado permite consultar esta reserva sem senha. Não o compartilhe publicamente.</small>
    {note&&<p className="success">{note}</p>}
    {error&&<div className="error" role="alert">{error}</div>}
    {!user&&<div className="registerInvite">
      <h4>Quer criar sua conta no Ajude e Ganhe?</h4>
      <p>O cadastro é opcional e não altera esta reserva.</p>
      <Link className="btn primary" to="/entrar?mode=register">Criar conta gratuitamente</Link>
    </div>}
    <button className="manualNewReservation" type="button" onClick={onReset}>Escolher outros números</button>
  </div>
}
