import { useState } from '#imports'
import { onBeforeRouteLeave, useRouter } from 'vue-router'
import type { AxiosInstance } from 'axios'
import { useAuth } from '~/stores/auth'
import { useFlashStore } from '~/stores/flashs'
import { useProductTable, type ProductListSnapshot } from './useProductTable'
import type { ActivationProduct } from '~/utils/activationProducts'

type ReturnState = ProductListSnapshot & {
  owner: 'company' | 'vendor'
  userId: number
  position: number
}

export function useActivationProducts(api: AxiosInstance, owner: ReturnState['owner']) {
  const auth = useAuth()
  const flash = useFlashStore()
  const saved = useState<ReturnState | null>('product-activation-return', () => null)
  const position = useRouter().options.history.state?.position
  const initial = saved.value?.owner === owner && saved.value.userId === auth.user?.id
    && saved.value.position === position ? saved.value : undefined
  saved.value = null

  const list = useProductTable<ActivationProduct>(api, owner, message => flash.error(message), initial)
  onBeforeRouteLeave(to => {
    // Save only the list entry that launched the editor. Searches stay out of the URL.
    if (/^\/admin\/product\/\d+\/?$/.test(to.path) && auth.user?.id && typeof position === 'number') {
      saved.value = {
        owner, userId: auth.user.id, position,
        table: { ...list.table }, viewMode: list.viewMode.value,
      }
    }
  })

  return list
}
