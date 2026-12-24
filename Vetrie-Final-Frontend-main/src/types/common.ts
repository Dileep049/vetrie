export interface NavItem {
  id: string
  label: string
  path?: string
  icon: string
  badge?: number | string
  children?: NavItem[]
  roles?: string[]
  permission?: string
}

export interface BreadcrumbItem {
  label: string
  path?: string
}

export interface PaginationMeta {
  page: number
  limit: number
  total: number
  totalPages: number
}

export interface ApiResponse<T> {
  success: boolean
  data: T
  message?: string
}

export interface TableColumn<T> {
  id: string
  header: string
  accessorKey?: keyof T
  cell?: (row: T) => React.ReactNode
  exportValue?: (row: T) => string | number | null | undefined
  sortable?: boolean
  hidden?: boolean
  className?: string
}

export interface SelectOption {
  label: string
  value: string
  disabled?: boolean
}

export interface Tenant {
  id: string
  name: string
  slug: string
  isActive: boolean
}
