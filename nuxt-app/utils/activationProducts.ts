export type ActivationProduct = {
  Vendor_Offer_Id?: number | null
  Offer_Is_Active?: boolean | number | string | null
  Seller_Name?: string | null
  id: number
  Product_Code?: string | null
  Product_Sku?: string | null
  Product_Name: string
  Product_Description?: string | null
  Product_Price: number
  Product_Stock?: number | null
  Status?: string | null
  Is_Active?: boolean | number | string | null
  deleted_at?: string | null
  Vendor_Id?: number | null
  Commission_Type?: string | null
  Commission_Value?: number | null
  created_at?: string | null
  vendor?: {
    Vendor_Code?: string | null
    Vendor_Name?: string | null
    Trade_Name?: string | null
  } | null
  department?: {
    Product_Department_Name?: string | null
  } | null
  sub_department?: {
    Sub_Department_Name?: string | null
  } | null
  subDepartment?: {
    Sub_Department_Name?: string | null
  } | null
  sub_sub_department?: {
    Product_Sub_Sub_Department_Name?: string | null
  } | null
  subSubDepartment?: {
    Product_Sub_Sub_Department_Name?: string | null
  } | null
}

export function vendorLabel(product: ActivationProduct) {
  return product.vendor?.Trade_Name || product.vendor?.Vendor_Name || product.Seller_Name
    || product.vendor?.Vendor_Code || (product.Vendor_Id ? 'Vendor #' + product.Vendor_Id : 'Vendor not found')
}

export function productIdentity(product: ActivationProduct, vendor = false) {
  const code = product.Product_Code || product.Product_Sku || '#' + product.id
  const name = product.Product_Name + ' (' + code + ')'
  if (!vendor) return name
  const offer = product.Vendor_Offer_Id ? ' · Offer #' + product.Vendor_Offer_Id : ''
  return name + ' · ' + vendorLabel(product) + offer
}

export function isActive(product: ActivationProduct) {
  const flag = product.Vendor_Offer_Id ? product.Offer_Is_Active ?? product.Is_Active : product.Is_Active
  return flag == null || Number(flag) === 1 || flag === 'true'
}

export function pageNumbers(page: number, last: number) {
  const start = Math.max(1, Math.min(page - 2, last - 4))
  return Array.from({ length: Math.min(5, last) }, (_, index) => start + index)
}
