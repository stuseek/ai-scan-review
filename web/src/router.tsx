import { useEffect, useState, type ReactNode } from 'react'

export function navigate(to: string) {
  history.pushState(null, '', to)
  dispatchEvent(new PopStateEvent('popstate'))
}

export function useUrl() {
  const [url, setUrl] = useState(() => new URL(location.href))
  useEffect(() => {
    const update = () => setUrl(new URL(location.href))
    addEventListener('popstate', update)
    return () => removeEventListener('popstate', update)
  }, [])
  return url
}

export function Link({ to, className, children }: { to: string; className?: string; children: ReactNode }) {
  return (
    <a
      href={to}
      className={className}
      onClick={(e) => {
        if (e.metaKey || e.ctrlKey) return // open in a new tab
        e.preventDefault()
        navigate(to)
      }}
    >
      {children}
    </a>
  )
}
