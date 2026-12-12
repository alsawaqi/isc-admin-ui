<script setup lang="ts">
import { ref, onMounted, watch, computed } from 'vue'
import { definePageMeta,useNuxtApp } from '#imports'
import { useFlashStore } from '~/stores/flashs'
const flash = useFlashStore()
definePageMeta({
     layout: 'admin',
     middleware: ['permission'],
     permission: 'addproductsdescription'
     
    })
const { $axios } = (useNuxtApp() as any);


    interface Department {
                        id: number
                        Product_Department_Name: string
                       }

 
   interface SubDepartment {
        id: number;
        Sub_Department_Name: string;
        }
        interface SubSubDepartment {
            id: number;
            Product_Sub_Sub_Department_Name: string;
        }

   interface Categories{
            product_department_id : number;
            product_sub_department_id : number;
            product_sub_sub_department_id : number;

        }


const form = ref<Categories>({
  product_department_id: 0,
  product_sub_department_id: 0,
  product_sub_sub_department_id: 0,
 
})


const departments = ref<Department[]>([])
const subDepartments = ref<SubDepartment[]>([])
const subSubDepartments = ref<SubSubDepartment[]>([])
const headers = ref<Array<{
  name: string
  input_type: 'text' | 'number' | 'select' | 'multiselect' | 'boolean'
  is_required: boolean
  show_in_filters: boolean
  show_in_table: boolean
  sort_order: number
  values: string[]
  _newVal?: string // <-- add this optional property
}>>([
  { name: '', input_type: 'text', is_required: false, show_in_filters: true, show_in_table: false, sort_order: 0, values: [], _newVal: '' }
])


const fetchDepartments = async () => {
  const res = await $axios.get('/api/productdepartment/all')
  departments.value = res.data
}

const fetchSubDepartments = async () => {
  if (!form.value.product_department_id) return
  const res = await $axios.get(`/api/sub-departments/${form.value.product_department_id}`)
  subDepartments.value = res.data.sub_departments
}

const fetchSubSubDepartments = async () => {
  if (!form.value.product_sub_department_id) return
  const res = await $axios.get(`/api/sub-sub-departments/${form.value.product_sub_department_id}`)
  subSubDepartments.value = res.data
}


// Reset dependents when parent changes
watch(() => form.value.product_department_id, async (deptId) => {
  form.value.product_sub_department_id = 0
  form.value.product_sub_sub_department_id = 0
  subDepartments.value = []
  subSubDepartments.value = []
  if (deptId) await fetchSubDepartments()
})

watch(() => form.value.product_sub_department_id, async (subId) => {
  form.value.product_sub_sub_department_id = 0
  subSubDepartments.value = []
  if (subId) await fetchSubSubDepartments()
})

const addHeaderField = () => {
  headers.value.push({
    name: '',
    input_type: 'text',
    is_required: false,
    show_in_filters: true, show_in_table: false,
    sort_order: 0,
    values: [],
    _newVal: ''          // ← keep the temp value for the tag editor
  })
}


const addValue = (i: number) => {
  const h = headers.value[i]
  h._newVal = (h._newVal || '').trim()
  if (h._newVal && !h.values.includes(h._newVal)) {
    h.values.push(h._newVal)
  }
  h._newVal = ''
}


const removeSpecHeader = (index: number) => {
  headers.value.splice(index, 1)
}


watch(() => form.value.product_department_id, fetchSubDepartments)
watch(() => form.value.product_sub_department_id, fetchSubSubDepartments)


const isSubmitDisabled = computed(() => {
  if (!form.value.product_sub_sub_department_id) return true
  if (headers.value.length === 0) return true
  if (headers.value.every(h => h.name.trim() === '')) return true
  // Allowed values are optional for any input_type (same as viewproductdescription.vue)
  return false
})


const submitSpecs = async () => {
  try {
    await $axios.post('/api/product-specifications/bulk', {
      sub_sub_category_id: form.value.product_sub_sub_department_id,
      specs: headers.value.map(h => ({
        name: h.name.trim(),
        input_type: h.input_type,
        is_required: h.is_required,
        show_in_filters: h.show_in_filters,
        show_in_table: h.show_in_table,
        sort_order: h.sort_order || 0,
        values: [...new Set(h.values.map(v => (v || '').trim()).filter(Boolean))]
      }))
    })
    flash.success('Product specifications submitted successfully')
    // Reset form
    form.value.product_department_id = 0
    form.value.product_sub_department_id = 0
    form.value.product_sub_sub_department_id = 0
    subDepartments.value = []
    subSubDepartments.value = []
    headers.value = [
      { name: '', input_type: 'text', is_required: false, show_in_filters: true, show_in_table: false, sort_order: 0, values: [], _newVal: '' }
    ] 
  } catch (e) {
    flash.error('Failed to submit product specifications: ' + (e as any).message)
  }
}

onMounted(async () => {
  await fetchDepartments()
 
})

</script>
<template>

    <div class="dashboard-main-body">
    <div class="d-flex flex-wrap align-items-center justify-content-between gap-3 mb-24">
        <h6 class="fw-semibold mb-0" style="color: #4345e3">Product Features/Specifications</h6>
        <ul class="d-flex align-items-center gap-2">
            <li class="fw-medium">
                <NuxtLink to="/admin" class="d-flex align-items-center gap-1 hover-text-primary">
                    <iconify-icon icon="solar:home-smile-angle-outline" class="icon text-lg"></iconify-icon>
                    Dashboard
                </NuxtLink>
            </li>
            <li>-</li>
            <li class="fw-medium">Product Features/Specifications</li>
        </ul>
    </div>

    <div class="card h-100 p-0 radius-12 overflow-hidden">
        <div class="card-body p-40">

            <p v-if="isSubmitDisabled" class="text-danger mt-2">
                Please select a sub sub category and enter at least one feature name.
                </p>

            <div class="col-lg-12">
                     <div class="card-header">
                            <h5 class="card-title mb-0">Create Product Feature/Specification</h5>
                     </div>


             <div class="card-body">

                <div class="col-md-12">
                                            <label class="form-label" for="spec-category">Category</label>
                                            <select id="spec-category" class="form-select" v-model="form.product_department_id" required>
                                              <option disabled :value="0">Select Category</option>
                                              <option v-for="dept in departments" :key="dept.id" :value="dept.id">{{ dept.Product_Department_Name }}</option>
                                            </select>
           </div>


           <div class="col-md-12">
                                            <label class="form-label" for="spec-subcategory">Subcategory</label>
                                            <select id="spec-subcategory" class="form-select" v-model="form.product_sub_department_id" required>
                                              <option disabled :value="0">Select Subcategory</option>
                                              <option v-for="sub in subDepartments" :key="sub.id" :value="sub.id">{{ sub.Sub_Department_Name }}</option>
                                            </select>
                                          </div>

                                          <div class="col-md-12">
                                            <label class="form-label" for="spec-leaf">Sub-subcategory</label>
                                            <select id="spec-leaf" class="form-select" v-model="form.product_sub_sub_department_id" required>
                                              <option disabled :value="0">Select Sub-subcategory</option>
                                              <option v-for="subsub in subSubDepartments" :key="subsub.id" :value="subsub.id">{{ subsub.Product_Sub_Sub_Department_Name }}</option>
                                            </select>
                                          </div>


                
             </div>        


            </div>
            
        </div>
    </div>






    </div>


    <div class="dashboard-main-body">

        <div class="card h-100 p-0 radius-12 overflow-hidden">
            <div class="card-body">

             <div class="row mb-24 gy-3 align-items-center" v-for="(h, index) in headers" :key="index">
                    <h5 class="col-sm-12 mb-3">Feature Description {{ index + 1 }}</h5>

              <div class="col-12 col-md-7 col-xxl-3">
                <input class="form-control" v-model="h.name" :placeholder="`Feature Description ${index + 1}`" />
              </div>

                  <div class="col-12 col-md-5 col-xxl-2">
                    <select class="form-select" v-model="h.input_type">
                      <option value="text">Text</option>
                      <option value="number">Number</option>
                      <option value="select">Select</option>
                      <option value="multiselect">Multi-select</option>
                      <option value="boolean">Boolean</option>
                    </select>
                  </div>

                  <div class="col-12 col-md-4 col-xxl-2">
                    <div class="form-check">
                      <input class="form-check-input" type="checkbox" v-model="h.is_required" :id="`req-${index}`">
                      <label class="form-check-label" :for="`req-${index}`">Required</label>
                    </div>
                  </div>

                  <div class="col-12 col-md-4 col-xxl-3">
                    <div class="form-check">
                      <input class="form-check-input" type="checkbox" v-model="h.show_in_filters" :id="`filters-${index}`">
                      <label class="form-check-label" :for="`filters-${index}`">Show in filters</label>
                    </div>
                    <div class="form-check mt-2">
                      <input class="form-check-input" type="checkbox" v-model="h.show_in_table" :id="`table-${index}`">
                      <label class="form-check-label" :for="`table-${index}`">Show in table</label>
                    </div>
                  </div>

                  <div class="col-12 col-md-4 col-xxl-2">
                    <input class="form-control" type="number" v-model.number="h.sort_order" placeholder="Sort order" />
                  </div>

                  <!-- Values tag editor for select/multiselect -->
                <!-- Allowed values (always visible) -->
                    <div class="col-sm-12">
                      <label class="form-label d-flex flex-wrap align-items-center gap-2">
                        Allowed values
                        <span
                          v-if="!['select','multiselect'].includes(h.input_type)"
                          class="badge bg-light text-muted text-wrap"
                          title="These values are only used when the type is Select or Multi-select"
                        >
                          used for Select / Multi-select
                        </span>
                      </label>

                      <div class="d-flex gap-2 flex-wrap mb-2">
                        <span v-for="(val, vi) in h.values" :key="vi" class="badge bg-secondary text-wrap text-break">
                          {{ val }}
                          <button
                            type="button"
                            class="btn btn-sm btn-link text-white"
                            @click="h.values.splice(vi, 1)"
                            aria-label="Remove value"
                          >×</button>
                        </span>
                        <span v-if="!h.values.length" class="text-muted small">No values yet</span>
                      </div>

                      <div class="input-group">
                        <input
                          class="form-control"
                          :id="`val-input-${index}`"
                          :placeholder="`Type a value and press Add`"
                          v-model="h._newVal"
                          @keyup.enter="addValue(index)"
                        />
                        <button class="btn btn-outline-primary" @click="addValue(index)">Add</button>
                        <button v-if="h.values.length" class="btn btn-outline-secondary" @click="h.values = []">Clear</button>
                      </div>
                      <small class="text-muted">Examples: Green, Yellow, 220V…</small>
                    </div>

                  <div class="col-sm-12">
                    <button class="btn btn-danger" @click="removeSpecHeader(index)">Remove</button>
                  </div>
             </div>

             </div>
             <div class="card-footer">
                  <button class="btn btn-primary" @click="addHeaderField">Add Feature Description +</button>

           

                    
 

                    <div class="form-group text-end">
                                                <button type="button" class="btn btn-primary" :disabled="isSubmitDisabled" @click="submitSpecs">Submit</button>
                                            </div>
                  
             </div>

        </div>

    </div>
    
</template>
