import { model } from 'mongoose'
import { defineSchoolScopedSchema } from './base.js'

export interface IInventoryItem {
  id: string
  tenantId: string
  schoolId: string
  name: string
  sku: string
  category: string
  quantity: number
  unit: string
  reorderLevel: number
  location?: string
  supplier?: string
  unitCost: number
  status: string
  lastRestocked?: string
  createdAt: string
  updatedAt: string
}

const inventorySchema = defineSchoolScopedSchema(
  {
    name: { type: String, required: true },
    sku: { type: String, required: true, index: true },
    category: { type: String, required: true },
    quantity: { type: Number, required: true },
    unit: { type: String, required: true },
    reorderLevel: { type: Number, required: true },
    location: String,
    supplier: String,
    unitCost: { type: Number, required: true },
    status: { type: String, default: 'in_stock', index: true },
    lastRestocked: String,
  },
  'inventory_items',
  [{ status: 1 }],
)

export const InventoryModel = model<IInventoryItem>('InventoryItem', inventorySchema)
