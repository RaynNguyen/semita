import type { ReactNode } from 'react'

/** One warning: what happened, what that means for the student's work, what to do now, and in a closed line how to stop it next time.
 * `bad` is only for something that must be fixed: red, and read out at once. Without it, screen readers read it when they are free. Buttons go in as children. */
export function Notice({ happened, means, now, why, bad, children }: {
  happened: string
  means: string
  now: string
  why: ReactNode
  bad?: boolean
  children?: ReactNode
}) {
  return (
    <div className="text-sm wrap-anywhere">
      {/* The alert is the message alone, so its buttons and the closed part are not read out with it. */}
      <div role={bad ? 'alert' : 'status'}>
        <p className={`font-medium ${bad ? 'text-miss' : ''}`}>{happened}</p>
        <p>{means}</p>
        <p>{now}</p>
      </div>
      {children && <div className="mt-2 flex flex-wrap gap-2">{children}</div>}
      <details className="mt-1 text-muted">
        <summary className="w-fit cursor-pointer phone:py-3">Why this happens</summary>
        <div className="mt-1">{why}</div>
      </details>
    </div>
  )
}
