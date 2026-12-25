import type { ComponentProps } from 'react'

export function AppScreen({ className, ...props }: ComponentProps<'section'>) {
  return <section className={className ? `app-screen ${className}` : 'app-screen'} {...props} />
}
