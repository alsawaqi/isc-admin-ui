<script setup lang="ts">
import { definePageMeta, useNuxtApp } from '#imports'
definePageMeta({
  layout: 'admin',
  middleware: ['permission'],
  permission: 'product master'
});

import { type Product } from '@/data/Product'
import { useProductType } from '~/data/producttype'
import { useProductsBrands } from '~/data/ProductsBrands';
import { ref, onMounted, watch, computed } from 'vue'
import { useFlashStore } from '~/stores/flashs'
import BulkPriceEditor from '~/components/admin/product/BulkPriceEditor.vue'
import { tiersToPayload, type BulkTierRow } from '~/utils/bulkPricing'


const flash = useFlashStore()

const { $axios } = (useNuxtApp() as any);

const { getProductType } = useProductType();
const { getProductBrands } = useProductsBrands();

// Steps: 1 = details, 2 = bulk prices (optional), 3 = images + submit, 4 = specifications
const steps = ref(1);
const productSteps = ['Product details', 'Bulk prices', 'Images', 'Specifications']

// Bulk price tiers (optional quantity-based pricing), posted after the product is created.
const bulkTiers = ref<BulkTierRow[]>([]);
const bulkTiersValid = ref(true);

const uploadedImages = ref<File[]>([])
const previewUrls = ref<string[]>([])

const barcodes = ref<string[]>([]);

const showBarcodeModal = ref(false);

const handleFileChange = (event: Event) => {
  const files = (event.target as HTMLInputElement).files
  if (!files) return

  for (const file of Array.from(files)) {
    uploadedImages.value.push(file)
    previewUrls.value.push(URL.createObjectURL(file))
  }
}

const removeImage = (index: number) => {
  uploadedImages.value.splice(index, 1)
  URL.revokeObjectURL(previewUrls.value[index])
  previewUrls.value.splice(index, 1)
}

const addBarcode = () => {
  barcodes.value.push('');
};

const nextStep = () => {
  if (steps.value < 4) {
    steps.value++;
  }
};
const prevStep = () => {
  if (steps.value > 1) {
    steps.value--;
  }
};


const restart = async () => {

  steps.value = 1;

  form.value = {
    product_department_id: 0,
    product_sub_department_id: 0,
    product_sub_sub_department_id: 0,
    product_type_id: '',
    product_brand_id: '',
    product_manufacture_id: '',
    name: '',
    name_ar: '',
    description: '',
    inhouse_barcode: '',
    product_sku: '',
    minimum_selling_price: 0,
    cost: null,
    price: 0,
    stock: 0,
    volume_type: '',
    Weight_Kg: 0,
    Length_Cm: 0,
    Width_Cm: 0,
    Height_Cm: 0

  };
  barcodes.value = [];
  bulkTiers.value = [];
  uploadedImages.value = [];
  previewUrls.value.forEach(url => URL.revokeObjectURL(url));
  previewUrls.value = [];

  await getLatestProducts();
};


interface Product_id {
  id: number;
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

interface ProductType {
  id: number;
  Product_Types_Name: string;
}

interface ProductBrand {
  id: number;
  Products_Brands_Name: string;
}

interface ProductManufacture {
  id: number;
  Products_Manufacture_Name: string;

}

interface ProductSpecificationDescription {
  id: number;
  Product_Specification_Description_Name: string;
  product_sub_sub_department_id: number;
  created_at: string;
  updated_at: string;
}

interface SpecOption { id: number; value: string }

interface ProductSpecificationProductVM {
  product_specification_description_id: number
  Product_Specification_Description_Name: string
  options: SpecOption[]          // <-- dropdown options from Product_Specification_Value_T
  product_specification_value_id?: number | null // <-- the chosen value id
}


const form = ref<Product>({
  product_department_id: 0,
  product_sub_department_id: 0,
  product_sub_sub_department_id: 0,
  product_type_id: '',
  product_brand_id: '',
  product_manufacture_id: '',
  name: '',
  name_ar: '',
  description: '',
  inhouse_barcode: '',
  product_sku: '',
  minimum_selling_price: 0,
  cost: null,
  price: 0,
  stock: 0,
  volume_type: 'cm' as 'mm' | 'cm' | 'm' | 'in' | 'ft', // default
  Weight_Kg: 0,
  Length_Cm: 0,
  Width_Cm: 0,
  Height_Cm: 0
});



const volumeUnitOptions = [
  { value: 'mm', label: 'Millimeter (mm)' },
  { value: 'cm', label: 'Centimeter (cm)' },
  { value: 'm', label: 'Meter (m)' },
  { value: 'in', label: 'Inch (in)' },
  { value: 'ft', label: 'Foot (ft)' },
]

const product_id = ref<Number>(0);
const productTypes = ref<ProductType[]>([]);
const productBrands = ref<ProductBrand[]>([]);
const ProductManufactures = ref<ProductManufacture[]>([]);
const departments = ref<Department[]>([]);
const subDepartments = ref<SubDepartment[]>([]);
const subSubDepartments = ref<SubSubDepartment[]>([]);
const productSpecificationProducts = ref<ProductSpecificationProductVM[]>([]);
const loading = ref<boolean>(false);
const loadingProducts = ref<boolean>(false);
const randomDigits = ref<Number>(0);


// Price floor: price must never be below the minimum selling price
const hasMinimumSellingPrice = computed(() =>
  form.value.minimum_selling_price !== '' &&
  form.value.minimum_selling_price !== null &&
  !isNaN(Number(form.value.minimum_selling_price)) &&
  Number(form.value.minimum_selling_price) >= 0
)

const priceBelowMinimum = computed(() =>
  hasMinimumSellingPrice.value &&
  form.value.price !== null &&
  Number(form.value.price) < Number(form.value.minimum_selling_price)
)

// Floor passed to the bulk price editor: tiers can never be priced below it.
const bulkFloor = computed<number | null>(() =>
  hasMinimumSellingPrice.value ? Number(form.value.minimum_selling_price) : null
)

const isStep1Valid = computed(() => {
  return (
    form.value.product_department_id &&
    form.value.product_sub_department_id &&
    form.value.product_sub_sub_department_id &&
    form.value.product_type_id &&
    form.value.inhouse_barcode.trim() !== '' &&
    form.value.name.trim() !== '' &&
    form.value.name_ar.trim() !== '' &&
    form.value.description.trim() !== '' &&
    hasMinimumSellingPrice.value &&
    !priceBelowMinimum.value &&
    form.value.price > 0 &&
    form.value.stock >= 0
  );
});


const fetchDepartments = async () => {
  const res = await $axios.get('/api/productdepartment/all')

  console.log('Departments fetched:', res.data);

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

const getproductspecifications = async (subSubDeptId: number) => {
  try {
    const response = await $axios.get('/api/product-specifications', {
      params: { product_sub_sub_department_id: subSubDeptId }
    })

    // Expecting each item like:
    // { id, Product_Specification_Description_Name, values: [{id, value}, ...] }
    productSpecificationProducts.value = response.data.map((spec: any) => ({
      Product_Specification_Description_Name: spec.Product_Specification_Description_Name,
      product_specification_description_id: spec.id,
      options: (spec.values || []).map((v: any) => ({ id: v.id, value: v.value })),
      product_specification_value_id: null
    }))
  } catch (error) {
    console.error('Failed to fetch product specifications:', error)
    throw error
  }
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


// Watchers for cascading
watch(() => form.value.product_department_id, fetchSubDepartments)
watch(() => form.value.product_sub_department_id, fetchSubSubDepartments)



const getLatestProducts = async () => {
  loadingProducts.value = true
  try {
    const response = await $axios.get('/api/latest-products')

    product_id.value = Number(response.data) > 0 ? Number(response.data) + 1 : 1;



    // Generate inhouse barcode with random 5 digits
    randomDigits.value = Math.floor(10000 + Math.random() * 90000)
    form.value.inhouse_barcode = `${product_id.value}-${randomDigits.value}`

  } catch (error) {
     flash.error('Failed to fetch latest products ID')
    throw error
  } finally {
    loadingProducts.value = false
  }
}


 
const submitForm = async () => {
  loading.value = true

  // Capture the bulk price tiers before the form state is reset below.
  const bulkTiersPayload = bulkTiers.value.length ? tiersToPayload(bulkTiers.value) : []

  try {
    const formData = new FormData()

    // Append regular fields
    formData.append('product_department_id', form.value.product_department_id.toString())
    formData.append('product_sub_department_id', form.value.product_sub_department_id.toString())
    formData.append('product_sub_sub_department_id', form.value.product_sub_sub_department_id.toString())
    formData.append('product_type_id', form.value.product_type_id.toString())
    if (form.value.product_brand_id !== 0) {
      formData.append('product_brand_id', form.value.product_brand_id.toString())
    }

    formData.append('product_manufacture_id', form.value.product_manufacture_id.toString())
    formData.append('name', form.value.name)
    formData.append('name_ar', form.value.name_ar)
    formData.append('description', form.value.description)
    formData.append('inhouse_barcode', randomDigits.value.toString())
    formData.append('minimum_selling_price', String(form.value.minimum_selling_price))
    if (form.value.cost !== null && form.value.cost !== '' && !isNaN(Number(form.value.cost))) {
      formData.append('cost', String(form.value.cost))
    }
    formData.append('price', form.value.price.toString())
    formData.append('stock', form.value.stock.toString())
    formData.append('Weight_Kg', form.value.Weight_Kg.toString())
    formData.append('Length_Cm', form.value.Length_Cm.toString())
    formData.append('Width_Cm', form.value.Width_Cm.toString())
    formData.append('Height_Cm', form.value.Height_Cm.toString())
    formData.append('volume_type', form.value.volume_type)
    formData.append('product_sku', form.value.product_sku)

    // Append barcodes as JSON string
    formData.append('barcodes', JSON.stringify(barcodes.value))



    // Append multiple images
    uploadedImages.value.forEach((file, index) => {
      formData.append(`file[]`, file)
    })


    const currentSubSubId = form.value.product_sub_sub_department_id;

    const response = await $axios.post('/api/productmaster', formData, {
      headers: { 'Content-Type': 'multipart/form-data' }
    });

    await getproductspecifications(currentSubSubId);

    form.value = {
      product_department_id: 0,
      product_sub_department_id: 0,
      product_sub_sub_department_id: 0,
      product_type_id: 0,
      product_brand_id: 0,
      product_manufacture_id: 0,
      name: '',
      name_ar: '',
      description: '',
      inhouse_barcode: '',
      product_sku: '',

      minimum_selling_price: 0,
      cost: null,
      price: 0,
      stock: 0,
      volume_type: '',
      Weight_Kg: 0,
      Length_Cm: 0,
      Width_Cm: 0,
      Height_Cm: 0
    }


    barcodes.value = []
    uploadedImages.value = []
    previewUrls.value.forEach(url => URL.revokeObjectURL(url))
    previewUrls.value = []


    product_id.value = response.data.data.id;

    // Save optional bulk price tiers now that the product exists. A failure here
    // must NOT lose the created product — surface it and let the admin retry
    // from the product edit page.
    if (bulkTiersPayload.length) {
      try {
        await $axios.post(`/api/productmaster/${response.data.data.id}/bulk-prices`, {
          tiers: bulkTiersPayload,
        })
      } catch (bulkError: any) {
        const bulkData = bulkError?.response?.data
        const bulkErrors = bulkData?.errors ? (Object.values(bulkData.errors).flat() as string[]) : []
        flash.warning(
          'Product was created, but saving bulk prices failed: ' +
          (bulkErrors.length ? bulkErrors.join(' ') : (bulkData?.message || 'Unknown error.')) +
          ' You can add bulk prices later from the product edit page.'
        )
      }
    }
    bulkTiers.value = []

    steps.value = 4

    flash.success('Product created successfully. Please proceed to add specifications.')



  } catch (error) {
    if (typeof error === 'object' && error !== null && 'response' in error && error.response && typeof error.response === 'object' && 'data' in error.response) {

      console.error('Submission failed:', error.response.data)
      const data = (error.response as any).data
      const validationErrors = data?.errors ? (Object.values(data.errors).flat() as string[]) : []
      flash.error(
        'Submission failed: ' +
        (validationErrors.length ? validationErrors.join(' ') : (data?.message || JSON.stringify(data)))
      )
    } else if (error instanceof Error) {
       flash.error('Submission failed: ' + error.message)
    } else {
      flash.error('An unknown error occurred during submission.')
    }
  } finally {
    loading.value = false
  }
}


const submitSpecs = async () => {
  // only send rows where the user actually chose a value
  const chosen = productSpecificationProducts.value
    .filter(s => s.product_specification_value_id != null)
    .map(s => ({
      product_specification_description_id: s.product_specification_description_id,
      product_specification_value_id: s.product_specification_value_id
    }))

  if (chosen.length === 0) {
    flash.error('Please select at least one specification value.')
    return
  }

  try {
    await $axios.post('/api/product-specification-products', {
      product_id: Number(product_id.value),
      specifications: chosen
    }) // axios sends JSON by default

    await getLatestProducts()
    steps.value = 1
    productSpecificationProducts.value = []

    flash.success('Product specs saved successfully')
  } catch (error) {
 
    flash.error('Failed to save product specs')
  }
}

watch(() => barcodes.value[0], (newVal) => {
  if (newVal === '') {
    barcodes.value.splice(0, 1);
  }
});


onMounted(async () => {

  if (barcodes.value.length === 0) {
    barcodes.value.push('');
  }

  await getLatestProducts()


  try {
    productTypes.value = await getProductType();
    productBrands.value = await getProductBrands();
    await getManufactures();
  } catch (error) {
    console.error('Failed to load product types:', error);
  }
  await fetchDepartments()
}
)


</script>

<template>

  <div class="dashboard-main-body">

    <div class="d-flex flex-wrap align-items-center justify-content-between gap-3 mb-24">
      <h6 class="fw-semibold mb-0" style="color: #8b5676">Create product</h6>
      <ul class="d-flex align-items-center gap-2">
        <li class="fw-medium">
          <NuxtLink to="/admin" class="d-flex align-items-center gap-1 hover-text-primary">
            <iconify-icon icon="solar:home-smile-angle-outline" class="icon text-lg"></iconify-icon>
            Dashboard
          </NuxtLink>
        </li>
        <li>-</li>
        <li class="fw-medium">Product Master</li>
      </ul>
    </div>

    <div class="row gy-4">
      <div class="col-lg-12">
        <div class="card">
          <ol class="product-steps" aria-label="Create product">
            <li v-for="(name, index) in productSteps" :key="name"
                :aria-current="steps === index + 1 ? 'step' : undefined" :class="{ complete: steps > index + 1 }">
              <span>{{ index + 1 }}</span>{{ name }}
            </li>
          </ol>
          <div class="product-progress" role="status">
            <strong>Step {{ steps }} of {{ productSteps.length }}</strong>
            <span v-if="steps === 4">Product #{{ product_id }} saved. Add the specification values below.</span>
            <span v-else-if="steps === 3">Save the product to continue to specifications.</span>
            <span v-else-if="!loadingProducts && product_id">Proposed product ID #{{ product_id }}</span>
          </div>


          <div class="card" v-show="steps === 1">
            <div class="card-header">
              <h6>Product Details</h6>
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
                    <select aria-label="Category" class="form-select" v-model="form.product_department_id" required>
                      <option disabled :value="0">Select Category</option>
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
                    <select aria-label="Subcategory" class="form-select" v-model="form.product_sub_department_id" required>
                      <option disabled :value="0">Select Subcategory</option>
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
                    <select aria-label="Sub-subcategory" class="form-select" v-model="form.product_sub_sub_department_id" required>
                      <option disabled :value="0">Select Sub-subcategory</option>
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
                    <select class="form-select" v-model="form.product_type_id" required>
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
                    <select class="form-select" v-model="form.product_brand_id" required>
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
                    <select class="form-select" v-model="form.product_manufacture_id" required>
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
                    <input type="text" v-model="form.product_sku" class="form-control"
                      placeholder="Enter product SKU" />
                  </div>
                </div>

                <!-- In House Barcode -->
                <div class="col-12 col-md-6">
                  <label class="form-label fw-semibold">In-house barcode</label>
                  <div class="icon-field">
                    <span class="icon">
                      <iconify-icon icon="mdi:barcode"></iconify-icon>
                    </span>
                    <input type="text" v-model="form.inhouse_barcode" class="form-control"
                      placeholder="Enter In house Barcode" disabled readonly />
                  </div>
                </div>

                <!-- Manufacturer Barcodes -->
                <div class="col-12 col-md-6">
                  <label class="form-label fw-semibold d-flex flex-wrap gap-1 justify-content-between align-items-center">
                    <span>Manufacturer Barcodes</span>
                    <small class="text-muted">({{ barcodes.length }} total)</small>
                  </label>
                  <div class="d-flex flex-column flex-sm-row align-items-sm-center gap-2">
                    <input type="text" v-model="barcodes[0]" class="form-control" placeholder="Enter Barcode" />
                    <button type="button" class="btn btn-outline-primary" @click="showBarcodeModal = true">
                      Manage
                    </button>
                  </div>
                </div>

                <!-- Product Name -->
                <div class="col-12 col-md-6">
                  <label class="form-label fw-semibold">Product Name</label>
                  <div class="icon-field">
                    <span class="icon">
                      <iconify-icon icon="mdi:tag-outline"></iconify-icon>
                    </span>
                    <input type="text" v-model="form.name" class="form-control" placeholder="Enter Product Name"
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
                    <input type="text" v-model="form.name_ar" class="form-control" placeholder="Enter Arabic Name"
                      required />
                  </div>
                </div>

                <!-- Description -->
                <div class="col-12 col-md-6">
                  <label class="form-label fw-semibold">Description</label>
                  <div class="icon-field">
                    <span class="icon">
                      <iconify-icon icon="mdi:text-box-outline"></iconify-icon>
                    </span>
                    <input type="text" v-model="form.description" class="form-control" placeholder="Enter Description"
                      required />
                  </div>
                </div>

                <!-- Minimum Selling Price -->
                <div class="col-12 col-md-6">
                  <label class="form-label fw-semibold">Minimum Selling Price</label>
                  <div class="icon-field">
                    <span class="icon">
                      <iconify-icon icon="mdi:cash-lock"></iconify-icon>
                    </span>
                    <input type="number" min="0" step="0.001" v-model="form.minimum_selling_price"
                      class="form-control" placeholder="Enter Minimum Selling Price" required />
                  </div>
                  <small v-if="!hasMinimumSellingPrice" class="text-danger">
                    Minimum selling price is required (0 or more).
                  </small>
                </div>

                <!-- Cost -->
                <div class="col-12 col-md-6">
                  <label class="form-label fw-semibold">Cost <span class="text-muted fw-normal">(optional)</span></label>
                  <div class="icon-field">
                    <span class="icon">
                      <iconify-icon icon="mdi:cash-multiple"></iconify-icon>
                    </span>
                    <input type="number" min="0" step="0.001" v-model="form.cost" class="form-control"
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
                    <input type="number" min="0" step="0.001" v-model="form.price"
                      :class="['form-control', priceBelowMinimum ? 'is-invalid' : '']" placeholder="Enter Price" required />
                  </div>
                  <small v-if="priceBelowMinimum" class="text-danger">
                    Price cannot be below the minimum selling price ({{ Number(form.minimum_selling_price || 0).toFixed(3) }}).
                  </small>
                </div>

                <!-- Stock -->
                <div class="col-12 col-md-6">
                  <label class="form-label fw-semibold">Stock</label>
                  <div class="icon-field">
                    <span class="icon">
                      <iconify-icon icon="mdi:warehouse"></iconify-icon>
                    </span>
                    <input type="number" v-model="form.stock" class="form-control" placeholder="Enter Stock" required />
                  </div>
                </div>

                <!-- Weight -->
                <div class="col-12 col-md-6">
                  <label class="form-label fw-semibold">Weight (Kg)</label>
                  <div class="icon-field">
                    <span class="icon">
                      <!-- you can add a weight icon here -->
                    </span>
                    <input type="number" v-model="form.Weight_Kg" class="form-control" placeholder="Enter Weight (Kg)"
                      required />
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


          <!-- Step 2: Bulk prices (optional quantity tiers) -->
          <div class="card" v-show="steps === 2">
            <div class="card-header">
              <h6>Bulk Prices <span class="text-muted fw-normal">(optional)</span></h6>
            </div>
            <div class="card-body">
              <p class="text-muted small mb-16">
                Define quantity ranges that get a special unit price (e.g. 5-10 pay 6.000, 51+ pay 5.000).
                Quantities not covered by any range pay the normal price. Leave empty to skip this step.
              </p>
              <BulkPriceEditor
                v-model="bulkTiers"
                :floor="bulkFloor"
                @update:valid="bulkTiersValid = $event"
              />
            </div>
          </div><!-- /.card -->


          <div class="card-body" v-show="steps === 3">
            <h5 class="mb-3">Upload Image for {{ form.name }}</h5>


            <div class="upload-image-wrapper d-flex align-items-center gap-3 flex-wrap">

              <!-- Multiple previews with remove buttons -->
              <div v-for="(url, index) in previewUrls" :key="index" class="position-relative"
                style="width: 100px; height: 100px;">
                <img :src="url" class="img-fluid radius-8 w-100 h-100 object-fit-cover" />
                <button class="btn btn-sm btn-danger position-absolute top-0 end-0" @click="removeImage(index)"
                  style="transform: translate(50%, -50%);">
                  ×
                </button>
              </div>

              <!-- Upload Button (always visible to add more) -->
              <label
                class="upload-file-multiple h-120-px w-120-px border input-form-light radius-8 overflow-hidden border-dashed bg-neutral-50 bg-hover-neutral-200 d-flex align-items-center flex-column justify-content-center gap-1"
                for="upload-file">
                <iconify-icon icon="solar:camera-outline" class="text-xl text-secondary-light"></iconify-icon>
                <span class="fw-semibold text-secondary-light">Upload</span>
                <input id="upload-file" type="file" hidden multiple accept="image/*" @change="handleFileChange" />
              </label>
            </div>





          </div>







          <div class="card" v-show="steps === 4">


            <div class="card-header">
              <h6>Enter Product Feature Values</h6>

            </div>
            <div class="card-body">


              <div class="row mb-24 gy-3 align-items-center" v-for="(spec, index) in productSpecificationProducts"
                :key="spec.product_specification_description_id">
                <label class="form-label mb-0 col-sm-2">{{ spec.Product_Specification_Description_Name }}</label>
                <div class="col-sm-10">
                  <div class="icon-field">


                    <select class="form-select" v-model.number="spec.product_specification_value_id"
                      :disabled="spec.options.length === 0">
                      <option :value="null" disabled>Select a value</option>
                      <option v-for="opt in spec.options" :key="opt.id" :value="opt.id">
                        {{ opt.value }}
                      </option>
                    </select>

                    <small v-if="spec.options.length === 0" class="text-muted">
                      No values configured for this spec yet.
                    </small>
                  </div>
                </div>
              </div>









            </div>





          </div>




          <div class="card-footer d-flex flex-column flex-sm-row flex-wrap gap-2 justify-content-between">
            <button class="btn btn-secondary border border-primary-600 text-md px-24 py-12 radius-8" @click="prevStep()"
              :disabled="steps === 1" v-if="steps !== 4">Previous</button>

            <button class="btn btn-primary border border-primary-600 text-md px-24 py-12 radius-8" @click="nextStep()"
              v-if="steps === 1 || steps === 2"
              :disabled="steps === 1 ? !isStep1Valid : !bulkTiersValid"> Next</button>

            <button class="btn btn-primary border border-primary-600 text-md px-24 py-12 radius-8"
              @click.prevent="submitForm()" v-if="steps === 3" :disabled="loading">
              <span v-if="loading" class="spinner-border spinner-border-sm me-2" role="status"
                aria-hidden="true"></span>
              Save product and continue
            </button>


            <button class="btn btn-secondary border border-primary-600 text-md px-24 py-12 radius-8" @click="restart()"
              v-if="steps === 4">Reset</button>
            <button class="btn btn-primary border border-primary-600 text-md px-24 py-12 radius-8"
              @click.prevent="submitSpecs()" v-if="steps === 4">
              <span v-if="loading" class="spinner-border spinner-border-sm me-2" role="status"
                aria-hidden="true"></span>
              Submit Specifications
            </button>



          </div>

        </div>
      </div>
    </div>



  </div>


  <!-- Barcode Modal -->
  <teleport to="body">
    <div v-if="showBarcodeModal">
      <div class="modal-backdrop fade show"></div>
      <div class="modal fade show d-block" tabindex="-1" style="background: rgba(0,0,0,0.3)">
        <div class="modal-dialog">
          <div class="modal-content">
            <div class="modal-header">
              <h5 class="modal-title">Manage Additional Barcodes ({{ barcodes.length }})</h5>
              <button type="button" class="btn-close" @click="showBarcodeModal = false"></button>
            </div>
            <div class="modal-body">
              <div v-for="(barcode, index) in barcodes" :key="index" class="d-flex align-items-center gap-2 mb-2">

                <input type="text" v-model="barcodes[index]" class="form-control" placeholder="Enter Barcode" required>
                <button type="button" class="btn btn-danger mt-2" @click="barcodes.splice(index, 1)">Remove</button>
              </div>
              <button type="button" class="btn btn-success" @click="addBarcode">Add Barcode</button>
            </div>
            <div class="modal-footer">
              <button type="button" class="btn btn-secondary" @click="showBarcodeModal = false">Close</button>
            </div>
          </div>
        </div>
      </div>
    </div>
  </teleport>




</template>

<style scoped>
.product-steps {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  padding: 0;
  margin: 0;
  list-style: none;
  border-block-end: 1px solid var(--admin-line);
}
.product-steps li, .product-progress {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 16px 20px;
  color: var(--admin-muted);
  font-size: 14px;
  font-weight: 600;
}
.product-steps span {
  display: grid;
  place-items: center;
  flex: 0 0 28px;
  height: 28px;
  border: 1px solid var(--admin-border);
  border-radius: 50%;
}
.product-steps .complete { color: var(--admin-positive); }
.product-steps [aria-current] {
  color: var(--admin-accent);
  background: var(--admin-tint);
  box-shadow: inset 0 -3px currentColor;
}
.product-steps [aria-current] span { background: #2059bf; border-color: #2059bf; color: white; }
.product-progress { flex-wrap: wrap; padding-block: 12px; font-weight: 400; font-size: 13px; }
.product-progress strong { color: var(--admin-text); }
@media (max-width: 880px) {
  .product-steps { grid-template-columns: repeat(2, minmax(0, 1fr)); }
  .product-steps li { padding: 10px; font-size: 13px; gap: 6px; overflow-wrap: anywhere; }
  .product-progress { padding: 10px; gap: 4px 10px; }
}
</style>
