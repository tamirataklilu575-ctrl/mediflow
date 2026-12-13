import { useEffect, useState } from 'react'
import type { ToastKind } from '../toast'

type Item = { id: number; message: string; kind: ToastKind }

export default function ToastHost() {
  const [items, setItems] = useState<Item[]>([])

  useEffect(() => {
    let nextId = 1

    function onToast(e: Event) {
      const { message, kind } = (
        e as CustomEvent<{ message: string; kind: ToastKind }>
      ).detail
      const id = nextId++
      setItems((list) => [...list, { id, message, kind }])
      window.setTimeout(
        () => setItems((list) => list.filter((i) => i.id !== id)),
        kind === 'error' ? 5500 : 3500,
      )
    }

    window.addEventListener('mediflow-toast', onToast)
    return () => window.removeEventListener('mediflow-toast', onToast)
  }, [])

  return (
    <div
      aria-live="polite"
      className="pointer-events-none fixed inset-x-4 bottom-4 z-50 flex flex-col items-center gap-2 sm:inset-x-auto sm:right-6 sm:items-end"
    >
      {items.map((i) => (
        <div
          key={i.id}
          role="status"
          className={`toast-in pointer-events-auto flex items-center gap-3 rounded-lg px-4 py-3 text-sm font-medium text-white shadow-lg ${
            i.kind === 'error' ? 'bg-red-600' : 'bg-ink'
          }`}
        >
          <span
            className={`flex h-5 w-5 items-center justify-center rounded-full text-xs ${
              i.kind === 'error' ? 'bg-white/25' : 'bg-blue-300 text-ink'
            }`}
          >
            {i.kind === 'error' ? '!' : '✓'}
          </span>
          {i.message}
        </div>
      ))}
    </div>
  )
}