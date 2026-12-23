import { useId } from 'react'

/** An open book with a path (an S) cut down its middle: "semita" is Latin for path. public/favicon.svg is the same drawing on a tile. */
export function Logo({ size }: { size: number }) {
  const path = useId()
  return (
    <span className="flex items-center gap-2 font-semibold tracking-tight text-ink" style={{ fontSize: size }}>
      <svg viewBox="0 0 64 64" width={size * 1.2} height={size * 1.2} aria-hidden="true">
        <mask id={path}>
          <path fill="#fff" d="M0 0h64v64H0z" />
          <path fill="none" stroke="#000" strokeWidth="8" strokeLinejoin="round" d="M32 0V12C32 21 22 20 22 28S42 36 42 43.5S32 51 32 58V66" />
        </mask>
        <path className="fill-accent" mask={`url(#${path})`} d="M3.5 14.5C3.5 12.5 4.5 11.2 6.5 10.6C15.5 8 25 9 32 15.5C39 9 48.5 8 57.5 10.6C59.5 11.2 60.5 12.5 60.5 14.5V50C60.5 52 59 53.2 57 52.7C48 50.5 39 51.5 32 58C25 51.5 16 50.5 7 52.7C5 53.2 3.5 52 3.5 50Z" />
      </svg>
      Semita
    </span>
  )
}
