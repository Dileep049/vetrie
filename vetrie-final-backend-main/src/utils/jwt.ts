import jwt from 'jsonwebtoken'
import { v4 as uuidv4 } from 'uuid'
import { env } from '../config/env.js'
import { kvDel, kvGet, kvKeys, kvSetex } from '../config/redis.js'
import { AppError } from './response.js'

export interface TokenPayload {
  sub: string
  email: string
  role: string
  tenantId?: string
  schoolId?: string
  studentId?: string
  parentId?: string
  jti: string
}

export interface AuthTokens {
  accessToken: string
  refreshToken: string
  refreshJti: string
}

export function signAccessToken(payload: Omit<TokenPayload, 'jti'>): string {
  const jti = uuidv4()
  return jwt.sign({ ...payload, jti }, env.JWT_ACCESS_SECRET, {
    expiresIn: env.JWT_ACCESS_EXPIRES_IN,
    issuer: 'vetrie',
    audience: 'vetrie-api',
  } as jwt.SignOptions)
}

export function signRefreshToken(payload: Omit<TokenPayload, 'jti'>): { token: string; jti: string } {
  const jti = uuidv4()
  const token = jwt.sign({ ...payload, jti }, env.JWT_REFRESH_SECRET, {
    expiresIn: env.JWT_REFRESH_EXPIRES_IN,
    issuer: 'vetrie',
    audience: 'vetrie-refresh',
  } as jwt.SignOptions)
  return { token, jti }
}

export function verifyAccessToken(token: string): TokenPayload {
  try {
    return jwt.verify(token, env.JWT_ACCESS_SECRET, {
      issuer: 'vetrie',
      audience: 'vetrie-api',
    }) as TokenPayload
  } catch {
    throw new AppError(401, 'Invalid or expired access token', 'INVALID_TOKEN')
  }
}

export function verifyRefreshToken(token: string): TokenPayload {
  try {
    return jwt.verify(token, env.JWT_REFRESH_SECRET, {
      issuer: 'vetrie',
      audience: 'vetrie-refresh',
    }) as TokenPayload
  } catch {
    throw new AppError(401, 'Invalid or expired refresh token', 'INVALID_REFRESH')
  }
}

export async function blacklistToken(jti: string, expiresInSeconds: number): Promise<void> {
  await kvSetex(`bl:${jti}`, expiresInSeconds, '1')
}

export async function isTokenBlacklisted(jti: string): Promise<boolean> {
  const result = await kvGet(`bl:${jti}`)
  return result === '1'
}

export async function storeRefreshToken(userId: string, jti: string, ttlSeconds: number): Promise<void> {
  await kvSetex(`rt:${userId}:${jti}`, ttlSeconds, '1')
}

export async function revokeRefreshToken(userId: string, jti: string): Promise<void> {
  await kvDel(`rt:${userId}:${jti}`)
}

export async function revokeAllRefreshTokens(userId: string): Promise<void> {
  const keys = await kvKeys(`rt:${userId}:*`)
  if (keys.length > 0) await kvDel(...keys)
}

export async function isRefreshTokenValid(userId: string, jti: string): Promise<boolean> {
  const result = await kvGet(`rt:${userId}:${jti}`)
  return result === '1'
}
