import { describe, it, expect } from 'vitest'
import { paginate, searchFilter, sortItems, slugify } from './helpers'

describe('helpers', () => {
  const items = [
    { id: '1', name: 'Alpha', score: 10 },
    { id: '2', name: 'Beta', score: 30 },
    { id: '3', name: 'Gamma', score: 20 },
  ]

  it('paginates results', () => {
    const result = paginate(items, { page: 1, limit: 2 })
    expect(result.data).toHaveLength(2)
    expect(result.meta.total).toBe(3)
    expect(result.meta.totalPages).toBe(2)
  })

  it('filters by search', () => {
    const filtered = searchFilter(items, 'beta', ['name'])
    expect(filtered).toHaveLength(1)
    expect(filtered[0].name).toBe('Beta')
  })

  it('sorts items ascending and descending', () => {
    const asc = sortItems(items, 'score', 'asc')
    expect(asc[0].score).toBe(10)
    const desc = sortItems(items, 'score', 'desc')
    expect(desc[0].score).toBe(30)
  })

  it('slugifies text', () => {
    expect(slugify('Hello World!')).toBe('hello-world')
  })
})
