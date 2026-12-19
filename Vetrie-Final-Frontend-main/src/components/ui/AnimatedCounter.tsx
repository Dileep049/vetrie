import { useEffect, useState } from 'react'
import { useReducedMotion } from 'framer-motion'

interface AnimatedCounterProps {
  value: string | number
  durationMs?: number
}

/** Smoothly animates numeric values (preserving currency prefixes, commas, decimals, and suffixes). */
export function AnimatedCounter({ value, durationMs = 650 }: AnimatedCounterProps) {
  const reduceMotion = useReducedMotion()
  const raw = String(value)
  const match = raw.match(/^([^0-9-]*)(-?[\d,]+(?:\.\d+)?)(.*)$/)
  const [display, setDisplay] = useState(raw)

  useEffect(() => {
    if (reduceMotion || !match) {
      setDisplay(raw)
      return
    }
    const [, prefix, numPart, suffix] = match
    const target = Number.parseFloat(numPart.replace(/,/g, ''))
    if (!Number.isFinite(target) || target === 0) {
      setDisplay(raw)
      return
    }

    const decimals = (numPart.split('.')[1] ?? '').length
    const hasCommas = numPart.includes(',')
    let rafId = 0
    const start = performance.now()

    const tick = (now: number) => {
      const elapsed = now - start
      const progress = Math.min(1, elapsed / durationMs)
      const eased = 1 - (1 - progress) ** 3
      const current = target * eased
      const formatted = decimals > 0
        ? current.toFixed(decimals)
        : Math.round(current).toString()

      let finalNum = formatted
      if (hasCommas) {
        const [intPart, decPart] = formatted.split('.')
        const withCommas = Number(intPart).toLocaleString('en-IN')
        finalNum = decPart !== undefined ? `${withCommas}.${decPart}` : withCommas
      }
      setDisplay(`${prefix}${finalNum}${suffix}`)
      if (progress < 1) {
        rafId = requestAnimationFrame(tick)
      } else {
        setDisplay(raw)
      }
    }

    rafId = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(rafId)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [raw, durationMs, reduceMotion])

  return <span>{display}</span>
}
