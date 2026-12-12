<script setup lang="ts">
defineProps<{ steps: string[]; active: number }>()
</script>

<template>
  <div class="shipping-progress mb-24">
    <ol class="shipping-steps" aria-label="Shipping setup">
      <li v-for="(step, i) in steps" :key="step"
          :aria-current="i + 1 === active ? 'step' : undefined"
          :class="['shipping-step radius-8', i + 1 === active ? 'bg-primary-600 text-white' : 'bg-primary-50 text-primary-600']">
        <span>{{ i + 1 }}</span>
        <span class="step-label">{{ step }}</span>
      </li>
    </ol>
    <p class="current-step mb-0 mt-2 fw-semibold" aria-live="polite">{{ steps[active - 1] }}</p>
  </div>
</template>

<style scoped>
.shipping-progress { container-type: inline-size; }
.shipping-steps {
  display: grid;
  grid-auto-flow: column;
  grid-auto-columns: minmax(0, 1fr);
  gap: .375rem;
  padding: 0;
  margin: 0;
  list-style: none;
}
.shipping-step {
  display: grid;
  align-content: center;
  padding: .5rem;
  text-align: center;
  font-size: .875rem;
  line-height: 1.35;
  overflow-wrap: anywhere;
}
.shipping-step > span:first-child { font-weight: 600; }
.current-step { display: none; }
@container (max-width: 54rem) {
  .step-label { position: absolute; clip-path: inset(50%); width: 1px; height: 1px; overflow: hidden; }
  .current-step { display: block; }
}
</style>
