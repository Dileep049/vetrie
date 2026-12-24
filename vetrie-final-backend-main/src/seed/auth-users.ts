import { connectDatabase, disconnectDatabase } from '../config/database.js'
import { env } from '../config/env.js'
import { logger } from '../config/logger.js'
import { Role } from '../models/Role.js'
import { SchoolModel } from '../models/School.js'
import { TenantModel } from '../models/Tenant.js'
import { User } from '../models/User.js'
import { authService } from '../services/auth.service.js'
import { ACCOUNTS, SEEDED_MANAGED_USER_PASSWORD } from './accounts.js'

async function seedAuthUsers(): Promise<void> {
  if (env.NODE_ENV !== 'development') {
    throw new Error('Demo authentication accounts can only be seeded in development')
  }

  await connectDatabase()
  try {
    const now = new Date().toISOString()
    const [{ INITIAL_ROLES, INITIAL_USERS }, { INITIAL_TENANTS, INITIAL_SCHOOLS }] = await Promise.all([
      import('../../../Vetrie-Final-Frontend-main/src/features/access-control/data/mockData.js'),
      import('../../../Vetrie-Final-Frontend-main/src/features/super-admin/data/mockData.js'),
    ])

    for (const tenant of INITIAL_TENANTS) {
      await TenantModel.updateOne(
        { id: tenant.id },
        { $setOnInsert: { ...tenant, createdAt: tenant.createdAt || now, updatedAt: tenant.updatedAt || now } },
        { upsert: true },
      )
    }

    for (const school of INITIAL_SCHOOLS) {
      await SchoolModel.updateOne(
        { id: school.id },
        { $setOnInsert: { ...school, createdAt: school.createdAt || now, updatedAt: school.updatedAt || now } },
        { upsert: true },
      )
    }

    const superAdminRole = {
      id: 'role-super-admin',
      name: 'Super Admin',
      slug: 'super_admin',
      description: 'Platform super administrator',
      permissions: ['*.*'],
      isSystem: true,
      createdAt: now,
      updatedAt: now,
    }

    for (const role of [superAdminRole, ...INITIAL_ROLES]) {
      await Role.updateOne(
        { id: role.id },
        { $setOnInsert: { ...role, createdAt: now, updatedAt: now } },
        { upsert: true },
      )
    }

    let created = 0
    let skipped = 0
    for (const account of ACCOUNTS) {
      const email = account.email.trim().toLowerCase()
      if (await User.exists({ email })) {
        skipped += 1
        continue
      }

      const managed = INITIAL_USERS.find((user) => user.email.toLowerCase() === email)
      await authService.createUserWithPassword({
        ...account,
        id: managed?.id ?? `usr-${email.replace(/[^a-z0-9]+/g, '-')}`,
        permissions: managed?.permissions ?? ['*.*'],
      })
      created += 1
    }

    for (const user of INITIAL_USERS) {
      const email = user.email.trim().toLowerCase()
      if (await User.exists({ email })) {
        skipped += 1
        continue
      }

      await authService.createUserWithPassword({
        id: user.id,
        email,
        password: SEEDED_MANAGED_USER_PASSWORD,
        firstName: user.firstName,
        lastName: user.lastName,
        role: user.role,
        roleId: user.roleId,
        tenantId: user.tenantId,
        schoolId: user.schoolId,
        schoolName: user.schoolName,
        permissions: user.permissions,
      })
      created += 1
    }

    logger.info('Authentication accounts seeded', { created, skipped })
  } finally {
    await disconnectDatabase()
  }
}

seedAuthUsers().catch((err: unknown) => {
  logger.error('Authentication account seeding failed', err)
  process.exitCode = 1
})
