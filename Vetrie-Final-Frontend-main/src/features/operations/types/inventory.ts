export type InventoryCategory =
  | 'stationery'
  | 'lab'
  | 'sports'
  | 'furniture'
  | 'electronics'
  | 'other'

export type StockStatus = 'in_stock' | 'low_stock' | 'out_of_stock'

export interface InventoryItem {
  id: string
  tenantId: string
  schoolId: string
  name: string
  sku: string
  category: InventoryCategory
  quantity: number
  unit: string
  reorderLevel: number
  location?: string
  supplier?: string
  unitCost: number
  status: StockStatus
  lastRestocked?: string
  createdAt: string
  updatedAt: string
}
