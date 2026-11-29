import { useMemo, useState } from 'react'
import qrFactory from '../vendor/qrcode.mjs'
import { buildPixPayload } from '../utils/pix'
import { money } from './CampaignCard'

const copyText = async text => {
  if (navigator.clipboard?.writeText) return navigator.clipboard.writeText(text)
  const area = document.createElement('textarea')
  area.value = text
  area.setAttribute('readonly', '')
  area.style.position = 'fixed'
  area.style.opacity = '0'
  document.body.appendChild(area)
  area.select()
  const ok = document.execCommand('copy')
  document.body.removeChild(area)
  if (!ok) throw new Error('Clipboard unavailable')
}

function QrSvg({ text }) {
  const { size, path } = useMemo(() => {
    const qr = qrFactory(0, 'M')
    qr.addData(text)
    qr.make()
    const count = qr.getModuleCount()
    let d = ''
    for (let r = 0; r < count; r++) for (let c = 0; c < count; c++) if (qr.isDark(r, c)) d += `M${c + 2},${r + 2}h1v1h-1z`
    return { size: count + 4, path: d }
  }, [text])
  return <svg className="pixQr" viewBox={`0 0 ${size} ${size}`} role="img" aria-label="QR Code do Pix com o valor da reserva" shapeRendering="crispEdges">
    <rect width={size} height={size} fill="#fff" />
    <path d={path} fill="#13261f" />
  </svg>
}

/** Pix com valor já preenchido, pago direto na chave do organizador. */
export default function PixPayment({ pixKey, pixHolder, city, amount, reference }) {
  const [copied, setCopied] = useState('')
  const [error, setError] = useState('')
  const payload = useMemo(() => {
    try { return buildPixPayload({ key: pixKey, name: pixHolder, city, amount, txid: reference }) }
    catch { return '' }
  }, [pixKey, pixHolder, city, amount, reference])

  const copy = async (text, what) => {
    setError('')
    try { await copyText(text); setCopied(what) }
    catch { setError('Não foi possível copiar automaticamente. Toque e segure o texto para copiar.') }
  }

  return <div className="pixPay">
    <div className="pixPayHead">
      <b>Pague com Pix</b>
      <span className="pixAmount">{money(amount)}</span>
    </div>
    {payload ? <>
      <p className="pixLead">O valor já vem preenchido. Confira o nome de quem recebe antes de confirmar no app do banco.</p>
      <button type="button" className="btn primary wide" onClick={() => copy(payload, 'code')}>
        {copied === 'code' ? 'Código copiado' : 'Copiar código Pix (copia e cola)'}
      </button>
      <ol className="pixSteps">
        <li>No app do seu banco, abra <b>Pix</b> e escolha <b>Pix copia e cola</b>.</li>
        <li>Cole o código e confira o valor e o recebedor: <b>{pixHolder}</b>.</li>
        <li>Pague e volte aqui para enviar o comprovante.</li>
      </ol>
      <details className="pixQrBox" open={typeof window !== 'undefined' && window.matchMedia?.('(pointer: fine)').matches}>
        <summary>Pagar lendo o QR Code em outro aparelho</summary>
        <QrSvg text={payload} />
      </details>
    </> : <p className="pixLead">Não foi possível montar o código com o valor para esta chave. Use a chave abaixo e digite o valor de <b>{money(amount)}</b>.</p>}
    <div className="pixManual">
      <span>Chave Pix do organizador</span>
      <strong>{pixKey}</strong>
      <span>Titular: <strong>{pixHolder}</strong></span>
      <button type="button" className="linkbtn" onClick={() => copy(pixKey, 'key')}>{copied === 'key' ? 'Chave copiada' : 'Copiar só a chave'}</button>
    </div>
    {error && <p className="error">{error}</p>}
  </div>
}
