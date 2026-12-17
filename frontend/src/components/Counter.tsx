import { useEffect, useState } from 'react'

// Counts from 0 up to the real number (stays still if the person prefers less motion)
function useCountUp(target: number, duration = 900) {
  const [value, setValue] = useState(0)

  useEffect(() => {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      setValue(target)
      return
    }
    let frame = 0
    const start = performance.now()
    const tick = (now: number) => {
      const t = Math.min((now - start) / duration, 1)
      const eased = 1 - Math.pow(1 - t, 3)
      setValue(target * eased)
      if (t < 1) frame = requestAnimationFrame(tick)
    }
    frame = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(frame)
  }, [target, duration])

  return value
}

export default function Counter({ value, decimals = 0 }: { value: number; decimals?: number }) {
  const shown = useCountUp(value)
  return <>{decimals > 0 ? shown.toFixed(decimals) : Math.round(shown)}</>
}