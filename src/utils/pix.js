// Pix "copia e cola" estático com valor (BR Code, padrão EMV do Banco Central).
// O pagamento vai direto para a chave do organizador; nenhum intermediário participa.

const onlyDigits = value => String(value || '').replace(/\D/g, '')

const isValidCpf = digits => {
  if (!/^\d{11}$/.test(digits) || /^(\d)\1{10}$/.test(digits)) return false
  const calc = len => {
    let sum = 0
    for (let i = 0; i < len; i++) sum += Number(digits[i]) * (len + 1 - i)
    const rest = (sum * 10) % 11
    return rest === 10 ? 0 : rest
  }
  return calc(9) === Number(digits[9]) && calc(10) === Number(digits[10])
}

const isValidCnpj = digits => {
  if (!/^\d{14}$/.test(digits) || /^(\d)\1{13}$/.test(digits)) return false
  const calc = len => {
    const weights = len === 12 ? [5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2] : [6, 5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2]
    const sum = weights.reduce((acc, w, i) => acc + Number(digits[i]) * w, 0)
    const rest = sum % 11
    return rest < 2 ? 0 : 11 - rest
  }
  return calc(12) === Number(digits[12]) && calc(13) === Number(digits[13])
}

/**
 * Identifica o tipo da chave Pix e devolve no formato exigido pelo Banco Central.
 * Retorna { type, key, label } ou null quando não dá para reconhecer.
 */
export function normalizePixKey(raw) {
  const text = String(raw || '').trim()
  if (!text) return null
  if (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(text)) return { type: 'email', key: text.toLowerCase(), label: 'E-mail' }
  if (/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(text)) return { type: 'evp', key: text.toLowerCase(), label: 'Chave aleatória' }
  if (/[a-z]/i.test(text)) return null

  const digits = onlyDigits(text)
  const looksLikePhone = /^\+/.test(text) || /\(\d{2}\)/.test(text)
  const looksLikeCpf = /^\d{3}\.\d{3}\.\d{3}-\d{2}$/.test(text)

  if (digits.length === 14 && !looksLikePhone && isValidCnpj(digits)) return { type: 'cnpj', key: digits, label: 'CNPJ' }
  if (digits.length === 11 && !looksLikePhone && (looksLikeCpf || isValidCpf(digits))) {
    if (isValidCpf(digits)) return { type: 'cpf', key: digits, label: 'CPF' }
  }
  // Celular: DDD + número, com ou sem o código do país.
  let phone = digits
  if ((phone.length === 12 || phone.length === 13) && phone.startsWith('55')) phone = phone.slice(2)
  if (phone.length === 10 || phone.length === 11) return { type: 'phone', key: '+55' + phone, label: 'Celular' }
  return null
}

// Texto aceito no BR Code: sem acentos, só caracteres ASCII imprimíveis.
const ascii = (value, max) => String(value || '')
  .normalize('NFD').replace(/[̀-ͯ]/g, '')
  .replace(/[^\x20-\x7E]/g, '').replace(/\s+/g, ' ').trim().slice(0, max)

const field = (id, value) => {
  const text = String(value)
  return id + String(text.length).padStart(2, '0') + text
}

export function crc16(payload) {
  let crc = 0xffff
  for (let i = 0; i < payload.length; i++) {
    crc ^= payload.charCodeAt(i) << 8
    for (let bit = 0; bit < 8; bit++) {
      crc = crc & 0x8000 ? ((crc << 1) ^ 0x1021) : crc << 1
      crc &= 0xffff
    }
  }
  return crc.toString(16).toUpperCase().padStart(4, '0')
}

/** Monta o código "copia e cola". Lança erro se a chave não puder ser reconhecida. */
export function buildPixPayload({ key, name, city, amount, txid }) {
  const normalized = normalizePixKey(key)
  if (!normalized) throw new Error('Chave Pix não reconhecida.')
  const value = Number(amount)
  const merchant = field('00', 'br.gov.bcb.pix') + field('01', normalized.key)
  const reference = String(txid || '').replace(/[^A-Za-z0-9]/g, '').slice(0, 25) || '***'
  let payload =
    field('00', '01') +
    field('26', merchant) +
    field('52', '0000') +
    field('53', '986') +
    (value > 0 ? field('54', value.toFixed(2)) : '') +
    field('58', 'BR') +
    field('59', ascii(name, 25) || 'ORGANIZADOR') +
    field('60', ascii(city, 15) || 'BRASIL') +
    field('62', field('05', reference)) +
    '6304'
  payload += crc16(payload)
  return payload
}
