type Amount = string | number

export interface OrderLine {
  id: number
  Quantity: number
  Price: Amount
  Subtotal: Amount
  Vat?: Amount | null
  Line_Discount_Amount?: Amount | null
  Original_Unit_Price?: Amount | null
  Product_Discount_Name?: string | null
  Status?: string | null
  product: {
    Product_Name: string
    Product_Code?: string | null
    Product_Master_Code?: string | null
    SKU?: string | null
    Length_Cm?: number | null
    Width_Cm?: number | null
    Height_Cm?: number | null
    Length_cm?: number | null
    Width_cm?: number | null
    Height_cm?: number | null
    Volume_Cbm?: number | null
    Weight_Kg?: number | null
  } | null
}

export function getOrderLines(order?: { orderlist?: OrderLine[] | null } | null): OrderLine[] {
  return Array.isArray(order?.orderlist) ? order.orderlist : []
}
