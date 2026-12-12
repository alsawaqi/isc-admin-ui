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
