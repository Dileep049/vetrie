import type { Role, UserRole } from '@/types/auth';
import type { ManagedUser, AuditLog } from '../types';
export declare const INITIAL_ROLES: Role[];
export declare const INITIAL_USERS: ManagedUser[];
export declare const INITIAL_AUDIT_LOGS: AuditLog[];
export declare function getRolePermissionsForUser(email: string): string[];
export declare function getRoleBySlug(slug: UserRole, tenantId?: string): Role | undefined;
//# sourceMappingURL=mockData.d.ts.map