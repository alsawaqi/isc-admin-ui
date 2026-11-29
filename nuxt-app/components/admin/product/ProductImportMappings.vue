<script setup lang="ts">
import { computed } from 'vue'
import type { ImportLookup, ImportPreview } from '~/types/productImport'
const props = defineProps<{ preview: ImportPreview; brandOptions: ImportLookup[]; canCreateBrands: boolean; categoryMap: Record<string, string>; brandMap: Record<string, string>; disabled: boolean }>()
const newBrands = computed(() => props.preview.brands.filter(brand => brand.selected_id === 'new'))
const needsBrandChoice = computed(() => props.preview.brands.some(brand => brand.selected_id === null && brand.source) || (!props.canCreateBrands && newBrands.value.length > 0))
const emit = defineEmits<{ category: [key: string, value: string]; brand: [key: string, value: string] }>()
const value = (event: Event) => (event.target as HTMLSelectElement).value
</script>

<template>
  <section class="mapping-card" aria-labelledby="mapping-title">
    <h2 id="mapping-title">2. Match categories and brands</h2>
    <div v-if="newBrands.length">
      <h3>{{ canCreateBrands ? 'New brands to create on confirmation' : 'New brands requiring permission' }} ({{ newBrands.length }})</h3>
      <ul class="new-brands">
        <li v-for="brand in newBrands" :key="brand.key">{{ brand.source }}</li>
      </ul>
    </div>
    <div v-for="group in preview.categories" :key="group.key" class="mapping-row">
      <label :for="`category-${group.key}`">{{ group.source }}</label>
      <select :id="`category-${group.key}`" :disabled="disabled" :value="categoryMap[group.key] ?? group.selected_id ?? ''" @change="emit('category', group.key, value($event))">
        <option value="">Choose an existing category</option>
        <option v-for="option in group.options" :key="option.id" :value="String(option.id)">{{ option.name }}</option>
      </select>
      <small v-if="!group.options.length">No matching category found. Correct the workbook name or add the category in category management.</small>
    </div>
    <details :open="needsBrandChoice">
      <summary>{{ needsBrandChoice ? 'Review brand matches' : 'Change brand matches (optional)' }}</summary>
      <div class="brands-grid">
        <div v-for="brand in preview.brands" :key="brand.key" class="mapping-row">
          <label :for="`brand-${brand.key}`">Brand: {{ brand.source }}</label>
          <select :id="`brand-${brand.key}`" :disabled="disabled" :value="brandMap[brand.key] ?? brand.selected_id ?? ''" @change="emit('brand', brand.key, value($event))">
            <option value="">Choose a brand</option>
            <option v-for="option in brandOptions" :key="option.id" :value="String(option.id)">{{ option.name }}</option>
            <option v-if="canCreateBrands" value="new">Create brand: {{ brand.source }}</option>
          </select>
        </div>
      </div>
    </details>
  </section>
</template>

<style scoped>
.mapping-card { background: white; border: 1px solid #dce3ed; border-radius: 12px; padding: 24px; margin-top: 20px; }
.mapping-card h2 { font-size: 19px; margin-bottom: 8px; }.mapping-card p,.mapping-row small { color: #526079; font-size: 14px; }
.mapping-row { display: grid; gap: 7px; margin-top: 16px; min-width: 0; }.mapping-row label { font-size: 14px; font-weight: 600; overflow-wrap: anywhere; }
.mapping-row select { padding: 10px; border: 1px solid #b9c6d8; border-radius: 7px; width: 100%; min-width: 0; background: white; color: #17243c; }
.brands-grid { display: grid; grid-template-columns: repeat(auto-fit,minmax(min(100%,260px),1fr)); gap: 0 20px; }
.mapping-card h3 { margin: 14px 0 6px; font-size: 16px; }
.new-brands { display: flex; flex-wrap: wrap; gap: 4px 20px; padding-inline-start: 20px; list-style: disc; }
.mapping-card details { margin-top: 18px; }.mapping-card summary { cursor: pointer; }
</style>
