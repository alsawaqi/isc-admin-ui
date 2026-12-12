<script setup lang="ts">
import { definePageMeta } from '#imports'
import { ref } from 'vue'
import Loyality from '~/components/systemparameters/loyality.vue'
import Vat from '~/components/systemparameters/vat.vue'
import Sliders from '~/components/systemparameters/sliders.vue'

definePageMeta({
  layout: 'admin',
  middleware: ['permission'],
  permission: 'system parameters'
})

 
const change = ref<string>('loyality');


const changeRoute = (newRoute: string) => {
    change.value = newRoute;
};  

</script>
<template>

       <div class="dashboard-main-body">

            <div class="d-flex flex-wrap align-items-center justify-content-between gap-3 mb-24">
                <h6 class="fw-semibold mb-0">System Parameters</h6>
                <ul class="d-flex align-items-center gap-2">
                    <li class="fw-medium">
                        <NuxtLink to="/admin" class="d-flex align-items-center gap-1 hover-text-primary">
                            <iconify-icon icon="solar:home-smile-angle-outline" class="icon text-lg"></iconify-icon>
                            Dashboard
                        </NuxtLink>
                    </li>
                    <li>-</li>
                    <li class="fw-medium">System Parameters</li>
                </ul>
            </div>

            <div class="row gy-4">
                <div class="col-xxl-3">
                    <div class="card h-100 p-0">
                        <div class="card-body p-24 parameter-menu">
                            <button type="button" :class="'btn  text-sm btn-sm px-12 py-12 w-100 radius-8 d-flex align-items-center gap-2 mb-16'
                                                        + (change === 'loyality' ? ' btn-primary' : ' btn-outline-secondary')"
                                                           @click="changeRoute('loyality')">
                              
                                Loyalty
                            </button>


                             <button type="button" :class="'btn  text-sm btn-sm px-12 py-12 w-100 radius-8 d-flex align-items-center gap-2 mb-16'
                                + (change === 'vat' ? ' btn-primary' : ' btn-outline-secondary')"
                                                           @click="changeRoute('vat')">
                               
                                Vat
                            </button>



                            <button type="button"
                                :class="'btn text-sm btn-sm px-12 py-12 w-100 radius-8 d-flex align-items-center gap-2 mb-16'
                                    + (change === 'sliders' ? ' btn-primary' : ' btn-outline-secondary')"
                                @click="changeRoute('sliders')">
                                UI Slider
                                </button>

                           

                        </div>
                    </div>
                </div>
                <div class="col-xxl-9">
                    <div class="card h-100 p-0 email-card">

                        <div class="card-body p-0">
                            <Loyality v-if="change === 'loyality'" />
                            <Vat v-else-if="change === 'vat'" />
                            <Sliders v-else-if="change === 'sliders'" />    
                        </div>
                        
                         
                    </div>
                </div>
            </div>
        </div>
</template>

<style scoped>
@media (max-width: 1399.98px) {
  .parameter-menu {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(min(100%, 10rem), 1fr));
    gap: .5rem;
  }
  .parameter-menu button {
    margin: 0 !important;
    white-space: normal;
    text-align: start;
  }
}
</style>
