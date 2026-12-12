export function canReceiveOrderAlerts(permissions: string[]) {
  return permissions.includes('orders placed') || permissions.includes('order delivery')
}
