/** The path (an S) bends around a busy day (the amber square). public/favicon.svg is the same drawing on a tile. */
export function Logo({ size }: { size: number }) {
  return (
    <span className="flex items-center gap-2 font-semibold tracking-tight text-ink" style={{ fontSize: size }}>
      <svg viewBox="0 0 64 64" width={size} height={size} aria-hidden="true">
        <path fill="none" stroke="currentColor" strokeWidth="8" strokeLinecap="round" strokeLinejoin="round" d="M49 10H23a9 9 0 0 0 0 18h18a13 13 0 0 1 0 26H15" />
        <rect x="13" y="35.5" width="11" height="11" rx="3" className="fill-why" />
      </svg>
      Semita
    </span>
  )
}
