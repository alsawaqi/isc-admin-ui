<script setup lang="ts">
import '~/components/admin/orders/order-layout.css'
import { adminStatusClass, adminStatusLabel } from '~/utils/adminAccessibility.js'
  import { definePageMeta, useNuxtApp,} from '#imports'
import { ref, onMounted, watch, reactive } from 'vue'

definePageMeta({
  layout: 'admin',
  middleware: ['permission'],
  permission: 'orders placed'

});

const { $axios, $r2Url } = (useNuxtApp() as any);


interface CustomerContact {
  id: number;
  Contact_Person_Name: string;
  Telephone: string;
  Email: string;
  created_at?: string;
  updated_at?: string;
}

interface Shipper {
  id: number;
  Shippers_Name: string;
}

interface PickupLocation {
  id: number;
  Location_Name?: string;
  Location_Name_Ar?: string;
}

interface Order {
  id: number;
  Order_Code: string;
  Transaction_Number: string;
  Total_Price: number;
  Shippers_Id: number;
  Shipping_Price: string
  Delivery_Type?: 'ship' | 'pickup' | string;
  Location_Id?: number | null;
  customer_contact?: CustomerContact;
  shipper?: Shipper;
  location?: PickupLocation | null;
  Status: string;
  has_vendor_items?: boolean | number;
  created_at?: string;
  updated_at?: string;
}


const table = reactive({
  page: 1,
  perPage: 10,
  search: '',
  sortBy: 'id',
  sortDir: 'desc',
})

// paginator info from backend
const pagination = ref({
  total: 0,
  from: 0,
  to: 0,
  last_page: 1,
})



const orders = ref<Order[]>([]);

const fulfillmentLabel = (order: Order) => {
  if (order.Delivery_Type === 'pickup') return 'Local Pickup'
  if (order.Delivery_Type === 'ship') return 'Ship to Address'
  return order.Delivery_Type || '-'
}

const fulfillmentName = (order: Order) => {
  if (order.Delivery_Type === 'pickup') {
    return order.location?.Location_Name || order.location?.Location_Name_Ar || '-'
  }
  return order.shipper?.Shippers_Name || '-'
}

const fulfillmentBadgeClass = (order: Order) => {
  if (order.Delivery_Type === 'pickup') return 'bg-info'
  if (order.Delivery_Type === 'ship') return 'bg-primary'
  return 'bg-secondary'
}

const fetchOrders = async () => {
  try {
    const { data } = await $axios.get('/api/orders-placed', {
      params: {
        page: table.page,
        per_page: table.perPage,
        search: table.search,
        sortBy: table.sortBy,
        sortDir: table.sortDir,
      }
    });



    orders.value = data.data;
    pagination.value = {
      total: data.total,
      from: data.from,
      to: data.to,
      last_page: data.last_page,
    }


  } catch (error) {
    console.error('Failed to fetch orders:', error);
  }
};



watch(
  () => [table.page, table.perPage, table.search, table.sortBy, table.sortDir],
  () => {
    fetchOrders()
  }
)

onMounted(async() => {
  await fetchOrders();
});

</script>
<template>

  <div class="dashboard-main-body order-workspace">


    <div class="d-flex flex-wrap align-items-center justify-content-between gap-3 mb-24">
      <h6 class="fw-semibold mb-0" style="color: #ef4444">View Orders</h6>
      <ul class="d-flex align-items-center gap-2">
        <li class="fw-medium">
          <NuxtLink to="/admin" class="d-flex align-items-center gap-1 hover-text-primary">
            <iconify-icon icon="solar:home-smile-angle-outline" class="icon text-lg"></iconify-icon>
            Dashboard
          </NuxtLink>
        </li>
        <li>-</li>
        <li class="fw-medium">View Orders</li>
      </ul>
    </div>



    <div class="card h-100 p-0 radius-12 overflow-hidden">
      <div class="card">
        <div class="card-header d-flex flex-wrap align-items-center justify-content-between gap-3">
          <div class="d-flex flex-wrap align-items-center gap-3 order-filters">
            <div class="d-flex align-items-center gap-2">
              <span>Show</span>
              <select aria-label="Orders per page" v-model.number="table.perPage" class="form-select form-select-sm w-auto">
                <option :value="10">10</option>
                <option :value="15">15</option>
                <option :value="20">20</option>
              </select>

            </div>
            <div class="icon-field">
              <input type="text" class="form-control form-control-sm w-auto" aria-label="Search orders" placeholder="Search"
                v-model="table.search" />
              <span class="icon">
                <iconify-icon icon="ion:search-outline"></iconify-icon>
              </span>
            </div>
          </div>

        </div>
        <div class="card-body">

          <div class="table-responsive table-scroll rounded-3 border shadow-sm">
            <table class="table order-records table-hover table-striped align-middle mb-0 table-sticky">
              <thead class="table-header-gradient text-white">
                <tr class="text-uppercase small">
                  <th class="py-3 px-3">
                    <div class="form-check m-0 d-flex align-items-center gap-2">
                       <label class="form-check-label fw-semibold" for="select-all">S.L</label>
                    </div>
                  </th>
                  <th class="py-3 px-3">Order Code</th>
                  <th class="py-3 px-3">Transaction Number</th>
                  <th class="py-3 px-3">Customer Name</th>
                  <th class="py-3 px-3">Customer Number</th>
                  <th class="py-3 px-3">Fulfillment</th>
                  <th class="py-3 px-3">Shipper / Pickup</th>
                  <th class="py-3 px-3 text-end">Shipping Price</th>
                  <th class="py-3 px-3 text-end">Total Price</th>
                  <th class="py-3 px-3">Status</th>
                  <th class="py-3 px-3">Created At</th>
                  <th class="py-3 px-3 text-center" style="width: 8rem;">Action</th>
                </tr>
              </thead>

              <tbody>
                <tr v-for="(order, index) in orders" :key="order.id">
                  <!-- checkbox + serial -->
                  <td data-label="No." class="py-2 px-3">
                    <div class="form-check m-0 d-flex align-items-center gap-2">
                      <label class="form-check-label text-muted small" :for="`check-${order.id}`">{{ index + 1
                        }}</label>
                    </div>
                  </td>

                  <!-- codes (truncate) -->
                  <td data-label="Order Code" class="py-2 px-3">
                    <div class="text-truncate fw-semibold font-monospace" style="max-width: 200px;">
                      {{ order.Order_Code || '-' }}
                    </div>
                    <span v-if="order.has_vendor_items" class="badge rounded-pill bg-warning text-dark mt-1" title="This order contains vendor-owned items">
                      Vendor items
                    </span>
                  </td>
                  <td data-label="Transaction Number" class="py-2 px-3">
                    <div class="text-truncate font-monospace" style="max-width: 200px;">
                      {{ order.Transaction_Number || '-' }}
                    </div>
                  </td>

                  <!-- customer -->
                  <td data-label="Customer Name" class="py-2 px-3">{{ order.customer_contact?.Contact_Person_Name || '-' }}</td>
                  <td data-label="Customer Number" class="py-2 px-3 text-nowrap">{{ order.customer_contact?.Telephone || '-' }}</td>
                  <td data-label="Fulfillment" class="py-2 px-3">
                    <span class="badge rounded-pill" :class="fulfillmentBadgeClass(order)">
                      {{ fulfillmentLabel(order) }}
                    </span>
                  </td>
                  <td data-label="Shipper / Pickup" class="py-2 px-3">{{ fulfillmentName(order) }}</td>

                  <!-- money chips -->
                  <td data-label="Shipping Price" class="py-2 px-3 text-end text-nowrap">
                    <span class="currency-chip omr">
                      <span class="fw-bold me-1">OMR</span>{{ Number(order.Shipping_Price || 0).toFixed(3) }}
                    </span>
                  </td>
                  <td data-label="Total Price" class="py-2 px-3 text-end text-nowrap">
                    <span class="currency-chip total">
                      <span class="fw-bold me-1">OMR</span>{{ Number(order.Total_Price || 0).toFixed(3) }}
                    </span>
                  </td>

                  <!-- status badge -->
                  <td data-label="Status" class="py-2 px-3">
                    <span class="order-status" :class="adminStatusClass(order.Status)">
                      {{ adminStatusLabel(order.Status) }}
                    </span>
                  </td>

                  <!-- date -->
                  <td data-label="Created At" class="py-2 px-3 text-nowrap">

                    {{ order.created_at ? new Date(order.created_at).toLocaleDateString('en-GB', {
                      day: '2-digit',
                      month: 'short', year: 'numeric' }) : '-' }}

                  </td>

                  <!-- actions -->
                  <td data-label="Action" class="py-2 px-3">
                    <div class="d-flex justify-content-center gap-2">
                      <NuxtLink :to="`/admin/orders/${order.id}`" class="btn btn-sm btn-primary px-3" :aria-label="`View order ${order.Order_Code || order.id}`">View</NuxtLink>

                    </div>
                  </td>
                </tr>
              </tbody>
            </table>
          </div>




          <div class="d-flex flex-wrap align-items-center justify-content-between gap-2 mt-24">
            <span>
              Showing {{ pagination.from || 0 }} to {{ pagination.to || 0 }} of {{ pagination.total || 0 }} entries
            </span>
            <ul class="pagination d-flex flex-wrap align-items-center gap-2 justify-content-center">
              <!-- Prev -->
              <li class="page-item" :class="{ disabled: table.page === 1 }">
                <a class="page-link text-secondary-light fw-medium radius-4 border-0 px-10 py-10 d-flex align-items-center justify-content-center h-32-px w-32-px bg-base"
                  href="javascript:void(0)" @click="table.page > 1 && (table.page -= 1)">
                  <iconify-icon icon="ep:d-arrow-left" class="text-xl"></iconify-icon>
                </a>
              </li>

              <!-- Page numbers -->
              <li v-for="p in pagination.last_page" :key="p" class="page-item">
                <a href="javascript:void(0)" @click="table.page = p" :class="[
                  'page-link fw-medium radius-4 border-0 px-10 py-10 d-flex align-items-center justify-content-center h-32-px w-32-px',
                  p === table.page
                    ? 'bg-primary-600 text-white'
                    : 'bg-primary-50 text-secondary-light'
                ]">
                  {{ p }}
                </a>
              </li>

              <!-- Next -->
              <li class="page-item" :class="{ disabled: table.page === pagination.last_page }">
                <a class="page-link text-secondary-light fw-medium radius-4 border-0 px-10 py-10 d-flex align-items-center justify-content-center h-32-px w-32-px bg-base"
                  href="javascript:void(0)" @click="table.page < pagination.last_page && (table.page += 1)">
                  <iconify-icon icon="ep:d-arrow-right" class="text-xl"></iconify-icon>
                </a>
              </li>
            </ul>

          </div>
        </div>
      </div>
    </div>






  </div>

</template>

<style scoped>
.order-status {
  display: inline-block;
  font-size: 13px;
  font-weight: 600;
  padding: 4px 9px;
  border-radius: 5px;
  background: var(--admin-tint);
  color: var(--admin-text);
}
.order-status.status-success { background: #def7ef; color: #07644f; }
.order-status.status-info { background: #e8efff; color: #1e50b5; }
.order-status.status-warning { background: #fff1d9; color: #8b4e07; }
.order-status.status-danger { background: #ffebee; color: #a8223b; }
</style>
