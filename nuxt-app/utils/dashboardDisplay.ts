const currency = new Intl.NumberFormat('en-US', { minimumFractionDigits: 3, maximumFractionDigits: 3 })
const numbers = new Intl.NumberFormat('en-US')
const calendar = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })

export function dashboardNumber(value: unknown, money = false) {
  if (value == null || value === '' || !Number.isFinite(Number(value))) return '—'
  return (money ? currency : numbers).format(Number(value))
}

export function dashboardDate(value: string) {
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? '—' : calendar.format(date)
}

export function dashboardDelta(value: number | null | undefined) {
  if (value == null || !Number.isFinite(value)) return ''
  const rounded = Number(value.toFixed(1))
  return (rounded > 0 ? '+' : '') + rounded.toFixed(1) + '%'
}

const axisDate = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' })

export function dashboardTick(value: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return value
  const date = new Date(value)
  return Number.isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== value ? value : axisDate.format(date)
}

export function statusShare(count: number, total: number) {
  if (!Number.isFinite(count) || !Number.isFinite(total) || count < 0 || total <= 0 || count > total) return ''
  const share = count / total * 100
  if (share > 0 && share < 0.1) return '<0.1%'
  if (share > 99.9 && share < 100) return '>99.9%'
  return Number(share.toFixed(1)) + '%'
}
