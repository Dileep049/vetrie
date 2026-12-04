import { useEffect, useState } from 'react'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import type { Role, UserRole } from '@/types/auth'
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
  Button,
  Input,
  Textarea,
  Select,
  SelectTrigger,
  SelectValue,
  SelectContent,
  SelectItem,
  Tabs,
  TabsList,
  TabsTrigger,
  TabsContent,
} from '@/components/ui'
import { PermissionMatrix } from './PermissionMatrix'
import { countPermissions } from '../utils/permissionUtils'

type RoleSlug = Exclude<UserRole, 'super_admin'>

const schema = z.object({
  name: z.string().min(2, 'Name is required'),
  slug: z.enum([
    'admin', 'hr', 'principal', 'hod', 'teacher', 'staff', 'crm', 'accounts', 'accountant', 'counsellor', 'inventory', 'parent', 'student',
  ]),
  description: z.string().min(5, 'Description is required'),
})

type FormData = z.infer<typeof schema>

interface RoleFormDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  role?: Role | null
  tenantId: string
  onSubmit: (data: FormData & { permissions: string[] }) => void
  isLoading?: boolean
}

export function RoleFormDialog({
  open,
  onOpenChange,
  role,
  tenantId: _tenantId,
  onSubmit,
  isLoading,
}: RoleFormDialogProps) {
  const [permissions, setPermissions] = useState<string[]>(role?.permissions ?? [])

  const { register, handleSubmit, reset, setValue, watch, formState: { errors } } = useForm<FormData>({
    resolver: zodResolver(schema),
    defaultValues: { name: '', slug: 'staff', description: '' },
  })

  const slug = watch('slug')

  useEffect(() => {
    if (role) {
      const slug = role.slug === 'super_admin' ? 'admin' : role.slug
      reset({ name: role.name, slug: slug as RoleSlug, description: role.description })
      setPermissions(role.permissions)
    } else {
      reset({ name: '', slug: 'staff', description: '' })
      setPermissions([])
    }
  }, [role, open, reset])

  const handleFormSubmit = (data: FormData) => {
    onSubmit({ ...data, permissions })
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-4xl max-h-[90vh] overflow-hidden flex flex-col">
        <DialogHeader>
          <DialogTitle>{role ? 'Edit Role' : 'Create Role'}</DialogTitle>
        </DialogHeader>
        <form onSubmit={handleSubmit(handleFormSubmit)} className="flex flex-col flex-1 overflow-hidden">
          <Tabs defaultValue="details" className="flex flex-col flex-1 overflow-hidden">
            <TabsList>
              <TabsTrigger value="details">Details</TabsTrigger>
              <TabsTrigger value="permissions">
                Permissions ({countPermissions(permissions)})
              </TabsTrigger>
            </TabsList>
            <TabsContent value="details" className="space-y-4 mt-4">
              <Input label="Role Name" error={errors.name?.message} {...register('name')} required disabled={role?.isSystem} />
              <div>
                <label className="block text-sm font-medium mb-1.5">Base Role Type</label>
                <Select value={slug} onValueChange={(v) => setValue('slug', v as RoleSlug)} disabled={role?.isSystem}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {(['admin', 'hr', 'principal', 'hod', 'teacher', 'staff', 'crm', 'accounts', 'accountant', 'counsellor', 'inventory', 'parent', 'student'] as RoleSlug[]).map((s) => (
                      <SelectItem key={s} value={s}>
                        {s === 'crm' ? 'CRE' : s === 'hod' ? 'HOD' : s.replace('_', ' ')}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <Textarea label="Description" error={errors.description?.message} {...register('description')} required />
            </TabsContent>
            <TabsContent value="permissions" className="flex-1 overflow-y-auto mt-4">
              <PermissionMatrix
                permissions={permissions}
                onChange={setPermissions}
                readOnly={role?.isSystem && role.slug === 'admin'}
              />
            </TabsContent>
          </Tabs>
          <DialogFooter className="mt-4">
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>Cancel</Button>
            <Button type="submit" isLoading={isLoading}>{role ? 'Save Changes' : 'Create Role'}</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
