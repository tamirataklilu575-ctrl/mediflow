type Props = { light?: boolean }

export default function Logo({ light = false }: Props) {
  return (
    <div
      className={`flex items-center gap-2 ${light ? 'text-white' : 'text-gray-900'}`}
    >
      <svg
        width="30"
        height="20"
        viewBox="0 0 120 80"
        fill="none"
        stroke="currentColor"
        strokeWidth="9"
        strokeLinecap="round"
        strokeLinejoin="round"
        className={light ? 'text-blue-300' : 'text-blue-600'}
        aria-hidden="true"
      >
        <path d="M4 44 H34 L46 10 L64 70 L76 44 H116" />
      </svg>
      <span className="text-lg font-semibold tracking-tight">MediFlow</span>
    </div>
  )
}