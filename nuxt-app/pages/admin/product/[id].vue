<script setup lang="ts">
definePageMeta({
  layout: 'admin',
  middleware: ['permission'],
  permission: 'product master',
});

import { ref, onMounted, computed, watch, nextTick } from 'vue'
import { useRoute } from 'vue-router'
 
import { useProductType } from '~/data/producttype'
import { useProductsBrands } from '~/data/ProductsBrands';
import { definePageMeta,useNuxtApp } from '#imports';
import BulkPriceEditor from '~/components/admin/product/BulkPriceEditor.vue'
import { normalizeTiers, tiersToPayload, validateTierRows, type BulkTierRow } from '~/utils/bulkPricing'


interface Product {
  Product_Department_Id: number;
  Product_Sub_Department_Id: number;
  Product_Sub_Sub_Department_Id: number;
  Product_Type_Id: any;
  Product_Brand_Id: any;
  Product_Manufacture_Id: any;
  Product_Name: string;
  Product_Name_Ar: string;
  Product_Description: string;
  Inhouse_Barcode_Source: string | null;
  Product_Sku: string;
  Minimum_Selling_Price: number | '' | null;
  Product_Cost: number | '' | null;
  Product_Price: number;
  Product_Stock: number;
  volume_type: string;
  Weight_Kg: number | string | null;
    Length_Cm: number;
    Width_Cm: number;
    Height_Cm: number;

}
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


interface ProductManufacture {
  id: number;
  Products_Manufacture_Name: string;

}

interface ProductBrand {
  id: number;
  Products_Brands_Name: string;
}

const route = useRoute();
const id = computed(() => route.params.id);
const weightInput = ref<HTMLInputElement | null>(null);
const expectedOfferStock = ref(0);
const offerParams = computed(() => route.query.vendor_offer_id ? { vendor_offer_id: Number(route.query.vendor_offer_id) } : {});

const { getProductType } = useProductType();
const { getProductBrands } = useProductsBrands();

const { $axios } = (useNuxtApp() as any);


const productBrands = ref<ProductBrand[]>([]);


const form = ref<Product>({
  Product_Department_Id: 0,
  Product_Sub_Department_Id: 0,
  Product_Sub_Sub_Department_Id: 0,
  Product_Type_Id: '',
  Product_Brand_Id: '',
  Product_Manufacture_Id: '',
  Product_Name: '',
  Product_Name_Ar: '',
  Product_Description: '',
  Inhouse_Barcode_Source: null,
  Product_Sku: '',
  Minimum_Selling_Price: null,
  Product_Cost: null,
  Product_Price: 0,
  Product_Stock: 0,
  volume_type: 'cm' as 'mm' | 'cm' | 'm' | 'in' | 'ft', // default
  Weight_Kg: 0,
  Length_Cm: 0,
  Width_Cm: 0,
  Height_Cm: 0
});


interface ProductType {
  id: number;
  Product_Types_Name: string;
}


const productTypes = ref<ProductType[]>([]);
const departments = ref<Department[]>([]);
const subDepartments = ref<SubDepartment[]>([]);
const subSubDepartments = ref<SubSubDepartment[]>([]);
const ProductManufactures = ref<ProductManufacture[]>([]);

const volumeUnitOptions = [
  { value: 'mm', label: 'Millimeter (mm)' },
  { value: 'cm', label: 'Centimeter (cm)' },
  { value: 'm', label: 'Meter (m)' },
  { value: 'in', label: 'Inch (in)' },
  { value: 'ft', label: 'Foot (ft)' },
]

type DimensionUnit = 'mm' | 'cm' | 'm' | 'in' | 'ft'

const metersPerUnit: Record<DimensionUnit, number> = {
  mm: 0.001,
  cm: 0.01,
  m: 1,
  in: 0.0254,
  ft: 0.3048,
}

const isDimensionUnit = (unit: unknown): unit is DimensionUnit =>
  typeof unit === 'string' && unit in metersPerUnit

const roundDimension = (value: number) => Number(value.toFixed(4))

const metersToUnit = (value: number | null | undefined, unit: DimensionUnit) =>
  roundDimension(Number(value || 0) / metersPerUnit[unit])

const convertUnitValue = (value: number | null | undefined, fromUnit: DimensionUnit, toUnit: DimensionUnit) =>
  roundDimension((Number(value || 0) * metersPerUnit[fromUnit]) / metersPerUnit[toUnit])

const hydratingProduct = ref(false)

// Bulk (quantity-tier) prices — loaded with the product, saved via a dedicated endpoint.
const bulkTiers = ref<BulkTierRow[]>([])
const bulkTiersValid = ref(true)
const savingBulk = ref(false)



const fetchDepartments = async () => {
  const res = await $axios.get('/api/productdepartment/all')
  departments.value = res.data
}

const fetchSubDepartments = async () => {
  if (!form.value.Product_Department_Id) return
  const res = await $axios.get(`/api/sub-departments/${form.value.Product_Department_Id}`)
  subDepartments.value = res.data.sub_departments
}

const fetchSubSubDepartments = async () => {
  if (!form.value.Product_Sub_Department_Id) return
  const res = await $axios.get(`/api/sub-sub-departments/${form.value.Product_Sub_Department_Id}`)
  subSubDepartments.value = res.data
}


const getManufactures = async () => {

  try {
    const response = await $axios.get('/api/productmanufacture/all');
    ProductManufactures.value = response.data;
  } catch (error) {
    console.error('Failed to fetch manufactures:', error);
    throw error;
  } finally {

  }

};


const getproducts = async (): Promise<void> => {
  try {
    const response = await $axios.get(`/api/productmaster/${id.value}`, { params: offerParams.value });
    const product = response.data;
    expectedOfferStock.value = Number(product.Product_Stock || 0);
    const unit = isDimensionUnit(product.volume_type) ? product.volume_type : 'm';

    hydratingProduct.value = true;
    form.value = {
      ...product,
      volume_type: unit,
      Length_Cm: metersToUnit(product.Length_Cm, unit),
      Width_Cm: metersToUnit(product.Width_Cm, unit),
      Height_Cm: metersToUnit(product.Height_Cm, unit),
    };
    // Relation key may be bulk_prices (Laravel snake-cased) or bulkPrices.
    bulkTiers.value = normalizeTiers((product as any).bulk_prices ?? (product as any).bulkPrices);
    await nextTick();
    hydratingProduct.value = false;
    console.log('Fetched product:', response.data);
  } catch (error) {
    hydratingProduct.value = false;
    console.error('Failed to fetch product:', error);
    throw error;
  } finally {

  }
};



watch(() => form.value.Product_Department_Id, fetchSubDepartments)
watch(() => form.value.Product_Sub_Department_Id, fetchSubSubDepartments)
watch(() => form.value.volume_type, (newUnit, oldUnit) => {
  if (hydratingProduct.value || !isDimensionUnit(newUnit) || !isDimensionUnit(oldUnit) || newUnit === oldUnit) {
    return
  }

  form.value.Length_Cm = convertUnitValue(form.value.Length_Cm, oldUnit, newUnit)
  form.value.Width_Cm = convertUnitValue(form.value.Width_Cm, oldUnit, newUnit)
  form.value.Height_Cm = convertUnitValue(form.value.Height_Cm, oldUnit, newUnit)
})


// Price floor: price must never fall below the minimum selling price
const normalizedMoney = (value: number | '' | null): number | null =>
  (value === '' || value === null || isNaN(Number(value))) ? null : Number(value)

const priceBelowMinimum = computed(() => {
  const min = normalizedMoney(form.value.Minimum_Selling_Price)
  const price = normalizedMoney(form.value.Product_Price)
  return min !== null && price !== null && price < min
})

// Floor passed to the bulk price editor: tiers can never be priced below it.
const bulkFloor = computed<number | null>(() => normalizedMoney(form.value.Minimum_Selling_Price))

const saveBulkPrices = async (): Promise<void> => {
  const errors = validateTierRows(bulkTiers.value, bulkFloor.value)
  if (errors.length) {
    alert(errors.join('\n'))
    return
  }

  savingBulk.value = true
  try {
    const payload = tiersToPayload(bulkTiers.value)
    const { data } = await $axios.post(`/api/productmaster/${id.value}/bulk-prices`, { tiers: payload }, { params: offerParams.value })

    // Re-sync from the server response when it returns the saved tiers.
    const saved = normalizeTiers(data?.tiers ?? data?.data ?? data)
    if (saved.length || payload.length === 0) {
      bulkTiers.value = saved
    }

    alert(payload.length ? 'Bulk prices saved successfully!' : 'Bulk prices cleared.')
  } catch (error: any) {
    console.error('Failed to save bulk prices:', error)
    const data = error?.response?.data
    const validationErrors = data?.errors ? (Object.values(data.errors).flat() as string[]) : []
    alert(validationErrors.length ? validationErrors.join(' ') : (data?.message || 'Failed to save bulk prices. Please try again.'))
  } finally {
    savingBulk.value = false
  }
}

const updateproducts = async (): Promise<void> => {

  if (weightInput.value && !weightInput.value.reportValidity()) return;

  if (priceBelowMinimum.value) {
    alert(`Price cannot be below the minimum selling price (${Number(form.value.Minimum_Selling_Price || 0).toFixed(3)}).`)
    return;
  }

  try {
   const payload = {
     ...form.value,
     ...(route.query.vendor_offer_id ? { expected_stock: expectedOfferStock.value } : {}),
     Minimum_Selling_Price: normalizedMoney(form.value.Minimum_Selling_Price),
     Product_Cost: normalizedMoney(form.value.Product_Cost),
   }
   let response = await $axios.put(`/api/productmaster/${id.value}`, payload, { params: offerParams.value });
     console.log('Product updated:', response.data);
   alert('Product updated successfully!');
    await getproducts();
  } catch (error: any) {
    console.error('Failed to update product:', error);
    const data = error?.response?.data
    const validationErrors = data?.errors ? (Object.values(data.errors).flat() as string[]) : []
    alert(validationErrors.length ? validationErrors.join(' ') : (data?.message || 'Failed to update product. Please try again.'));
  } finally {

  }


};



onMounted(async () => {
  await fetchDepartments();

  await getproducts();

  await getManufactures();
 productTypes.value = await getProductType();
 productBrands.value = await getProductBrands();

});

</script>
<template>


  <div class="dashboard-main-body">
    <p v-if="route.query.vendor_offer_id" class="alert alert-info">Price, cost, minimum price, stock and bulk prices apply to this seller only. Names, descriptions, images and specifications are shared by all sellers of this product.</p>
    <div class="d-flex flex-wrap align-items-center justify-content-between gap-3 mb-24">
      <h6 class="fw-semibold mb-0" style="color: #8b5676">Editing Products</h6>
      <ul class="d-flex align-items-center gap-2">
        <li class="fw-medium">
          <NuxtLink to="/admin" class="d-flex align-items-center gap-1 hover-text-primary">
            <iconify-icon icon="solar:home-smile-angle-outline" class="icon text-lg"></iconify-icon>
            Dashboard
          </NuxtLink>
        </li>
        <li>-</li>
        <li class="fw-medium">Editing Products</li>
      </ul>
    </div>


    <div class="row gy-4">
      <div class="col-lg-12">
        <div class="card">
          <div class="card-header">
            <h5 class="card-title mb-0">Edit Product</h5>
          </div>


          <div class="card">
            <div class="card-header">
              <h6>Edit Product Details</h6>
            </div>

            <div class="card-body">
              <div class="row g-4"><!-- g-4 = gap between boxes -->

                <!-- Category -->
                <div class="col-12 col-md-6">
                  <label class="form-label fw-semibold">Category</label>
                  <div class="icon-field">
                    <span class="icon">
                      <iconify-icon icon="carbon:category"></iconify-icon>
                    </span>
                    <select class="form-select" v-model="form.Product_Department_Id" required>
                      <option disabled value="">Select Category</option>
                      <option v-for="dept in departments" :key="dept.id" :value="dept.id">
                        {{ dept.Product_Department_Name }}
                      </option>
                    </select>
                  </div>
                </div>

                <!-- Sub Category -->
                <div class="col-12 col-md-6">
                  <label class="form-label fw-semibold">Subcategory</label>
                  <div class="icon-field">
                    <span class="icon">
                      <iconify-icon icon="carbon:subcategory"></iconify-icon>
                    </span>
                    <select class="form-select" v-model="form.Product_Sub_Department_Id" required>
                      <option disabled value="">Select Subcategory</option>
                      <option v-for="sub in subDepartments" :key="sub.id" :value="sub.id">
                        {{ sub.Sub_Department_Name }}
                      </option>
                    </select>
                  </div>
                </div>

                <!-- Sub Sub Category -->
                <div class="col-12 col-md-6">
                  <label class="form-label fw-semibold">Sub-subcategory</label>
                  <div class="icon-field">
                    <span class="icon">
                      <iconify-icon icon="mdi:subdirectory-arrow-right"></iconify-icon>
                    </span>
                    <select class="form-select" v-model="form.Product_Sub_Sub_Department_Id" required>
                      <option disabled value="">Select Sub-subcategory</option>
                      <option v-for="subsub in subSubDepartments" :key="subsub.id" :value="subsub.id">
                        {{ subsub.Product_Sub_Sub_Department_Name }}
                      </option>
                    </select>
                  </div>
                </div>

                <!-- Types -->
                <div class="col-12 col-md-6">
                  <label class="form-label fw-semibold">Types</label>
                  <div class="icon-field">
                    <span class="icon">
                      <iconify-icon icon="mdi:shape-outline"></iconify-icon>
                    </span>
                    <select class="form-select" v-model="form.Product_Type_Id" required>
                      <option disabled value="">Select Product Type</option>
                      <option v-for="type in productTypes" :key="type.id" :value="type.id">
                        {{ type.Product_Types_Name }}
                      </option>
                    </select>
                  </div>
                </div>

                <!-- Brands -->
                <div class="col-12 col-md-6">
                  <label class="form-label fw-semibold">Brands</label>
                  <div class="icon-field">
                    <span class="icon">
                      <iconify-icon icon="mdi:tag-multiple-outline"></iconify-icon>
                    </span>
                    <select class="form-select" v-model="form.Product_Brand_Id" required>
                      <option disabled value="">Select Product Brand</option>
                      <option v-for="brand in productBrands" :key="brand.id" :value="brand.id">
                        {{ brand.Products_Brands_Name }}
                      </option>
                    </select>
                  </div>
                </div>

                <!-- Manufacturers -->
                <div class="col-12 col-md-6">
                  <label class="form-label fw-semibold">Manufacturers</label>
                  <div class="icon-field">
                    <span class="icon">
                      <iconify-icon icon="mdi:factory"></iconify-icon>
                    </span>
                    <select class="form-select" v-model="form.Product_Manufacture_Id" required>
                      <option disabled value="">Select Product Manufacturer</option>
                      <option v-for="manufacture in ProductManufactures" :key="manufacture.id" :value="manufacture.id">
                        {{ manufacture.Products_Manufacture_Name }}
                      </option>
                    </select>
                  </div>
                </div>

                <!-- Product SKU -->
                <div class="col-12 col-md-6">
                  <label class="form-label fw-semibold">Product SKU</label>
                  <div class="icon-field">
                    <span class="icon">
                      <iconify-icon icon="mdi:barcode"></iconify-icon>
                    </span>
                    <input type="text" v-model="form.Product_Sku" class="form-control"
                      placeholder="Enter Product Sku" />
                  </div>
                </div>

                <div class="col-12 col-md-6">
                  <label for="inhouse-barcode" class="form-label fw-semibold">In-house barcode</label>
                  <div class="icon-field">
                    <span class="icon"><iconify-icon icon="mdi:barcode"></iconify-icon></span>
                    <input id="inhouse-barcode" type="text" class="form-control" readonly
                      :value="form.Inhouse_Barcode_Source ?? ''" placeholder="No in-house barcode recorded" />
                  </div>
                </div>

                <!-- Product Name -->
                <div class="col-12 col-md-6">
                  <label class="form-label fw-semibold">Product Name</label>
                  <div class="icon-field">
                    <span class="icon">
                      <iconify-icon icon="mdi:tag-outline"></iconify-icon>
                    </span>
                    <input type="text" v-model="form.Product_Name" class="form-control" placeholder="Enter Product Name"
                      required />
                  </div>
                </div>

                <!-- Product Name Arabic -->
                <div class="col-12 col-md-6">
                  <label class="form-label fw-semibold">Product Name (Arabic)</label>
                  <div class="icon-field">
                    <span class="icon">
                      <iconify-icon icon="mdi:translate"></iconify-icon>
                    </span>
                    <input type="text" v-model="form.Product_Name_Ar" class="form-control" placeholder="Enter Arabic Name" />
                  </div>
                </div>

                <!-- Description -->
                <div class="col-12 col-md-6">
                  <label class="form-label fw-semibold">Description</label>
                  <div class="icon-field">
                    <span class="icon">
                      <iconify-icon icon="mdi:text-box-outline"></iconify-icon>
                    </span>
                    <input type="text" v-model="form.Product_Description" class="form-control" placeholder="Enter Description" />
                  </div>
                </div>

                <!-- Minimum Selling Price -->
                <div class="col-12 col-md-6">
                  <label class="form-label fw-semibold">Minimum Selling Price</label>
                  <div class="icon-field">
                    <span class="icon">
                      <iconify-icon icon="mdi:cash-lock"></iconify-icon>
                    </span>
                    <input type="number" min="0" step="0.001" v-model="form.Minimum_Selling_Price" class="form-control"
                      placeholder="Enter Minimum Selling Price" />
                  </div>
                </div>

                <!-- Cost -->
                <div class="col-12 col-md-6">
                  <label class="form-label fw-semibold">Cost <span class="text-muted fw-normal">(optional)</span></label>
                  <div class="icon-field">
                    <span class="icon">
                      <iconify-icon icon="mdi:cash-multiple"></iconify-icon>
                    </span>
                    <input type="number" min="0" step="0.001" v-model="form.Product_Cost" class="form-control"
                      placeholder="Enter Cost" />
                  </div>
                </div>

                <!-- Price -->
                <div class="col-12 col-md-6">
                  <label class="form-label fw-semibold">Price</label>
                  <div class="icon-field">
                    <span class="icon">
                      <iconify-icon icon="mdi:currency-usd"></iconify-icon>
                    </span>
                    <input type="number" min="0" step="0.001" v-model="form.Product_Price"
                      :class="['form-control', priceBelowMinimum ? 'is-invalid' : '']" placeholder="Enter Price" required />
                  </div>
                  <small v-if="priceBelowMinimum" class="text-danger">
                    Price cannot be below the minimum selling price ({{ Number(form.Minimum_Selling_Price || 0).toFixed(3) }}).
                  </small>
                </div>

                <!-- Stock -->
                <div class="col-12 col-md-6">
                  <label class="form-label fw-semibold">Stock</label>
                  <div class="icon-field">
                    <span class="icon">
                      <iconify-icon icon="mdi:warehouse"></iconify-icon>
                    </span>
                    <input type="number" v-model="form.Product_Stock" class="form-control" placeholder="Enter Stock" required />
                  </div>
                </div>

                <!-- Weight -->
                <div class="col-12 col-md-6">
                  <label class="form-label fw-semibold">Weight (Kg)</label>
                  <div class="icon-field">
                    <span class="icon">
                      <!-- you can add a weight icon here -->
                    </span>
                    <input ref="weightInput" type="number" min="0" max="9999999.999" step="0.001" v-model="form.Weight_Kg"
                      class="form-control" placeholder="Enter Weight (Kg)" />
                  </div>
                </div>

                <!-- Measurement Type -->
                <div class="col-12 col-md-6">
                  <label class="form-label fw-semibold">Input Unit (stored as meters)</label>
                  <div class="icon-field">
                    <span class="icon">
                      <!-- unit icon -->
                    </span>
                    <select class="form-select" v-model="form.volume_type">
                      <option v-for="u in volumeUnitOptions" :key="u.value" :value="u.value">
                        {{ u.label }}
                      </option>
                    </select>
                  </div>
                </div>

                <!-- Length -->
                <div class="col-12 col-md-6">
                  <label class="form-label fw-semibold">Length</label>
                  <div class="icon-field">
                    <span class="icon"></span>
                    <input type="number" v-model="form.Length_Cm" class="form-control" placeholder="Enter length in selected unit"
                      required />
                  </div>
                </div>

                <!-- Width -->
                <div class="col-12 col-md-6">
                  <label class="form-label fw-semibold">Width</label>
                  <div class="icon-field">
                    <span class="icon"></span>
                    <input type="number" v-model="form.Width_Cm" class="form-control" placeholder="Enter width in selected unit"
                      required />
                  </div>
                </div>

                <!-- Height -->
                <div class="col-12 col-md-6">
                  <label class="form-label fw-semibold">Height</label>
                  <div class="icon-field">
                    <span class="icon"></span>
                    <input type="number" v-model="form.Height_Cm" class="form-control" placeholder="Enter height in selected unit"
                      required />
                  </div>
                </div>

              </div><!-- /.row -->
            </div><!-- /.card-body -->
          </div><!-- /.card -->


          <!-- Bulk prices (quantity tiers) -->
          <div class="card">
            <div class="card-header d-flex flex-wrap align-items-center justify-content-between gap-2">
              <h6 class="mb-0">Bulk Prices <span class="text-muted fw-normal">(quantity tiers)</span></h6>
              <button
                class="btn btn-primary btn-sm"
                :disabled="savingBulk || !bulkTiersValid"
                @click="saveBulkPrices()"
              >
                {{ savingBulk ? 'Saving...' : 'Save Bulk Prices' }}
              </button>
            </div>
            <div class="card-body">
              <p class="text-muted small mb-16">
                Quantity ranges that get a special unit price. Quantities outside every range pay the
                normal price. Saving replaces the existing tiers; removing all rows clears bulk pricing.
              </p>
              <BulkPriceEditor
                v-model="bulkTiers"
                :floor="bulkFloor"
                @update:valid="bulkTiersValid = $event"
              />
            </div>
          </div><!-- /.card -->


            <div class="card-footer d-flex justify-content-between">

      <button class="btn btn-secondary" @click="updateproducts()">Update Product</button>
    </div>


        </div>

        
      </div>
    </div>



  


  </div>



</template>
