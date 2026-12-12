import { AbilityBuilder, createMongoAbility } from '@casl/ability'
import { defineNuxtPlugin } from '#app'
import { watch } from 'vue'
import { useAuth } from '~/stores/auth'

export default defineNuxtPlugin(() => {
  const auth = useAuth()
  const ability = createMongoAbility()

  watch(() => auth.permissions, (permissions) => {
    const { can, rules } = new AbilityBuilder(createMongoAbility)
    for (const permission of permissions) {
      const [action, subject] = permission.split(' ')
      if (action && subject) {
        can(action, subject.charAt(0).toUpperCase() + subject.slice(1))
      }
    }
    ability.update(rules)
  }, { immediate: true, flush: 'sync' })

  return { provide: { ability } }
})
