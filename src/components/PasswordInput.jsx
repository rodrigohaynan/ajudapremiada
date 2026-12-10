import { useState } from 'react'

const Eye = () => <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
  <path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z" /><circle cx="12" cy="12" r="3" />
</svg>

const EyeOff = () => <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
  <path d="M10.6 5.1A10.8 10.8 0 0 1 12 5c6.4 0 10 7 10 7a17.6 17.6 0 0 1-3.2 4.1M6.6 6.6C3.8 8.4 2 12 2 12s3.6 7 10 7a9.7 9.7 0 0 0 5.4-1.6" />
  <path d="M9.9 9.9a3 3 0 0 0 4.2 4.2" /><path d="M3 3l18 18" />
</svg>

/** Campo de senha com botão de olho para mostrar ou ocultar o que foi digitado. */
export default function PasswordInput(props) {
  const [visible, setVisible] = useState(false)
  return <span className="passwordField">
    <input {...props} type={visible ? 'text' : 'password'} autoCapitalize="none" autoCorrect="off" spellCheck={false} />
    <button type="button" className="passwordToggle" onClick={() => setVisible(v => !v)}
      aria-label={visible ? 'Ocultar senha' : 'Mostrar senha'} aria-pressed={visible} title={visible ? 'Ocultar senha' : 'Mostrar senha'}>
      {visible ? <EyeOff /> : <Eye />}
    </button>
  </span>
}
