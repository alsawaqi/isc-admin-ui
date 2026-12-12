<script setup lang="ts">
import { definePageMeta } from '#imports'
import CompletedOrdersList from '~/components/admin/orders/CompletedOrdersList.vue'

definePageMeta({
  layout: 'admin',
  middleware: ['permission'],
  permission: 'order delivery',
})
</script>

<template>
  <CompletedOrdersList />
</template>
