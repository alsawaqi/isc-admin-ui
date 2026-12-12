import type { Client } from '@pusher/push-notifications-web'

type OrderDevice = Pick<Client, 'start' | 'getDeviceId' | 'setDeviceInterests' | 'stop'>

export function canReceiveOrderAlerts(permissions: string[]) {
  return permissions.includes('orders placed') || permissions.includes('order delivery')
}

// Beams writes cannot be aborted. Serialize them across login changes on the same browser.
const pending = new WeakMap<OrderDevice, Promise<void>>()

function enqueue(client: OrderDevice, operation: () => Promise<void>) {
  const result = (pending.get(client) ?? Promise.resolve()).then(operation)
  pending.set(client, result.catch(() => {}))
  return result
}

async function clearInterests(client: OrderDevice) {
  try {
    // Keep the existing browser registration so a future login needs no permission prompt.
    await client.setDeviceInterests([])
  } catch {
    await client.stop()
  }
}

export function disconnectOrderDevice(client: OrderDevice, disable?: (id: string) => Promise<void>) {
  return enqueue(client, async () => {
    const id = await client.getDeviceId()
    if (!id) return
    try {
      await clearInterests(client)
    } finally {
      await disable?.(id)
    }
  })
}

export function connectOrderDevice(
  client: OrderDevice,
  mode: 'enable' | 'migrate',
  signal: AbortSignal,
  register: (id: string) => Promise<{ status?: string, interest?: string }>,
) {
  return enqueue(client, async () => {
    if (signal.aborted) return
    // getDeviceId restores the SDK's existing registration without requesting permission.
    if (mode === 'enable') await client.start()
    const id = await client.getDeviceId()
    if (signal.aborted) return
    if (!id) {
      if (mode === 'migrate') return
      throw new Error('No notification device available.')
    }
    try {
      const { status, interest } = await register(id)
      if (signal.aborted) return
      if (status !== 'ok' || typeof interest !== 'string' || !/^admin-orders-[a-f0-9]{64}$/.test(interest)) {
        throw new Error('Invalid order notification registration.')
      }
      await client.setDeviceInterests([interest])
    } catch (error) {
      // Never fall back to the legacy shared interest or a prior account on failure.
      if (!signal.aborted) await clearInterests(client)
      throw error
    }
  })
}
