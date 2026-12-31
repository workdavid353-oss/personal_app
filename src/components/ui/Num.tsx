import type { HTMLAttributes } from 'react'

interface Props extends HTMLAttributes<HTMLElement> { trend?: 'up' | 'down' }

/** A number, price or percent. Always left to right, so its sign stays in front in Hebrew too. */
export function Num({ trend, ...rest }: Props) {
  return <bdi dir="ltr" data-trend={trend} {...rest} />
}
