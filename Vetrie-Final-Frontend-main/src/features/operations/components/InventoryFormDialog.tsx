import { useEffect } from 'react'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import type { InventoryItem, InventoryCategory } from '../types/inventory'
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter,
  Button, Input,
  Select, SelectTrigger, SelectValue, SelectContent, SelectItem,
} from '@/components/ui'

const schema = z.object({
  name: z.string().min(2),
  sku: z.string().min(2),
  category: z.enum(['stationery', 'lab', 'sports', 'furniture', 'electronics', 'other']),
  quantity: z.number().min(0),
  unit: z.string().min(1),
  reorderLevel: z.number().min(0),
  location: z.string().optional(),
  supplier: z.string().optional(),
  unitCost: z.number().min(0),
})

type FormData = z.infer<typeof schema>

interface InventoryFormDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  item?: InventoryItem | null
  onSubmit: (data: FormData) => void
  isLoading?: boolean
}

export function InventoryFormDialog({ open, onOpenChange, item, onSubmit, isLoading }: InventoryFormDialogProps) {
  const { register, handleSubmit, reset, setValue, watch, formState: { errors } } = useForm<FormData>({
    resolver: zodResolver(schema),
    defaultValues: { name: '', sku: '', category: 'stationery', quantity: 0, unit: 'pcs', reorderLevel: 10, unitCost: 0 },
  })

  const category = watch('category')

  useEffect(() => {
    if (item) {
      reset({
        name: item.name, sku: item.sku, category: item.category,
        quantity: item.quantity, unit: item.unit, reorderLevel: item.reorderLevel,
        location: item.location ?? '', supplier: item.supplier ?? '', unitCost: item.unitCost,
      })
    } else {
      reset({ name: '', sku: '', category: 'stationery', quantity: 0, unit: 'pcs', reorderLevel: 10, unitCost: 0, location: '', supplier: '' })
    }
  }, [item, open, reset])

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg max-h-[90vh] overflow-y-auto">
        <DialogHeader><DialogTitle>{item ? 'Edit Item' : 'Add Inventory Item'}</DialogTitle></DialogHeader>
        <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
          <Input label="Item Name" error={errors.name?.message} {...register('name')} required />
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Input label="SKU" error={errors.sku?.message} {...register('sku')} required />
            <div>
              <label className="block text-sm font-medium mb-1.5">Category</label>
              <Select value={category} onValueChange={(v) => setValue('category', v as InventoryCategory)}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="stationery">Stationery</SelectItem>
                  <SelectItem value="lab">Lab</SelectItem>
                  <SelectItem value="sports">Sports</SelectItem>
                  <SelectItem value="furniture">Furniture</SelectItem>
                  <SelectItem value="electronics">Electronics</SelectItem>
                  <SelectItem value="other">Other</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <Input label="Quantity" type="number" error={errors.quantity?.message} {...register('quantity', { valueAsNumber: true })} required />
            <Input label="Unit" error={errors.unit?.message} {...register('unit')} required />
            <Input label="Reorder Level" type="number" {...register('reorderLevel', { valueAsNumber: true })} />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Input label="Location" {...register('location')} />
            <Input label="Supplier" {...register('supplier')} />
          </div>
          <Input label="Unit Cost (₹)" type="number" error={errors.unitCost?.message} {...register('unitCost', { valueAsNumber: true })} required />
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>Cancel</Button>
            <Button type="submit" isLoading={isLoading}>{item ? 'Save' : 'Add Item'}</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
