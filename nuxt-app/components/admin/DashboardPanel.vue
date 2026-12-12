<script setup lang="ts">
defineProps<{
  title: string
  source: { loading: boolean; failed: boolean }
  subtitle?: string
  empty?: string
  customHeading?: boolean
  link?: string
  linkLabel?: string
}>()
</script>

<template>
  <section class="dash-panel" :aria-busy="source.loading" :aria-label="title">
    <div v-if="!customHeading || source.loading || source.failed" class="dash-header">
      <div>
        <h2>{{ title }}</h2>
        <div v-if="subtitle" class="dash-subtitle">{{ subtitle }}</div>
      </div>
      <NuxtLink v-if="link" :to="link">
        {{ linkLabel }} <i aria-hidden="true" class="ri-arrow-right-s-line" />
      </NuxtLink>
    </div>
    <div v-if="source.loading" class="dash-placeholder">Loading…</div>
    <div v-else-if="source.failed" class="dash-placeholder">{{ title }} unavailable.</div>
    <div v-else-if="empty" class="dash-placeholder">{{ empty }}</div>
    <template v-else>
      <slot />
    </template>
  </section>
</template>

<style scoped>
.dash-panel {
  min-width: 0; display: flex; flex-direction: column;
  padding: 19px 20px; border: 1px solid var(--admin-border); border-radius: 15px;
  background: var(--admin-surface); box-shadow: 0 2px 5px rgb(33 63 115 / 3%);
}
.dash-header { display: flex; align-items: flex-start; justify-content: space-between; gap: 6px 12px; flex-wrap: wrap; margin-bottom: 12px; }
.dash-header h2 { font-size: 19px !important; line-height: 1.3 !important; color: var(--admin-text); font-weight: 700; letter-spacing: -.4px; margin: 0; }
.dash-subtitle { margin-top: 4px; font-size: 13px; line-height: 1.5; color: var(--admin-muted); }
.dash-header a { display: inline-flex; align-items: center; color: var(--admin-accent); font-size: 14px; font-weight: 600; gap: 4px; }
.dash-header a:hover { text-decoration: underline; }
.dash-header i { font-size: 18px; }
.dash-placeholder { display: grid; place-items: center; text-align: center; font-size: 14px; color: var(--admin-muted); min-height: 96px; flex: 1; }
@media (max-width: 600px) { .dash-panel { padding: 16px; } }
</style>
