/** The shared looks. Session blocks and day columns are buttons too, so never style every button. */
const press = 'motion-safe:transition-transform motion-safe:enabled:active:scale-[.96]'
const off = 'disabled:border-transparent disabled:bg-surface-2 disabled:text-muted'
export const primary = `rounded-full border border-transparent bg-accent px-4 py-2 text-sm font-medium text-on-accent ${press} ${off}`
export const quiet = `rounded-full border border-line bg-surface px-4 py-2 text-sm font-medium ${press} ${off}`
/** The quiet button inside a card or a row */
export const small = `rounded-full border border-line bg-surface px-3 py-1.5 text-sm font-medium ${press} ${off}`
/** Inputs and selects. Add the padding and width where it is used. */
export const field = 'min-w-0 rounded-[10px] border border-edge bg-surface text-sm'
export const card = 'rounded-2xl border border-line bg-surface'
export const title = 'text-[30px] font-semibold tracking-tight'
/** The page grid: 12 columns, 20px apart, inside the page's margins. On a phone it is one column and the spans do nothing. */
export const pageGrid = 'grid grid-cols-12 gap-5 phone:flex phone:flex-col'
/** A page of rows: 8 columns from the first one, or more on a small window so its rows keep their room. */
export const pageRows = 'col-span-12 min-[1280px]:col-span-10 min-[1440px]:col-span-8'
/** Cards that float: popover, menu, dialog, notice */
export const float = 'border border-line bg-surface shadow-[0_2px_6px_rgb(0_0_0/.08),0_16px_40px_-8px_rgb(0_0_0/.24)]'
