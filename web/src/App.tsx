import { useState } from 'react'
import { AgentsPage } from './pages/AgentsPage'
import { Home } from './pages/Home'
import { HowItWorks } from './pages/HowItWorks'
import { ProjectPage } from './pages/Project'
import { ScanPage } from './pages/Scan'
import { Link, useUrl } from './router'

export function App() {
  const url = useUrl()
  const [theme, setTheme] = useState(document.documentElement.dataset.theme!)
  const project = url.pathname.match(/^\/projects\/([\w.-]+\/[\w.-]+)/)?.[1]
  const scanId = url.pathname.match(/^\/scans\/([\w-]+)/)?.[1]

  function toggleTheme() {
    const next = theme === 'dark' ? 'light' : 'dark'
    document.documentElement.dataset.theme = localStorage.theme = next
    setTheme(next)
  }

  return (
    <div>
      <header className="border-b border-line bg-surface">
        <div className="mx-auto flex h-13 max-w-[1440px] items-center gap-4 px-4 whitespace-nowrap md:gap-6 lg:px-8">
          <Link to="/" className="flex items-center gap-2 font-semibold">
            <svg width="16" height="16" viewBox="0 0 16 16" className="text-accent" aria-hidden>
              <path d="M8 1 15 8 8 15 1 8Z M8 5 11 8 8 11 5 8Z" fill="none" stroke="currentColor" strokeWidth="1.5" />
            </svg>
            <span className="max-sm:sr-only">AI Scan Review</span>
          </Link>
          <Link to="/" className="text-fg-2 hover:text-fg">Projects</Link>
          <Link to="/agents" className="text-fg-2 hover:text-fg">Agents</Link>
          <Link to="/how" className="text-fg-2 hover:text-fg">How it works</Link>
          <button className="btn ml-auto" onClick={toggleTheme}>{theme === 'dark' ? 'Light' : 'Dark'} theme</button>
        </div>
      </header>
      <main className="mx-auto w-full max-w-[1440px] px-4 pt-6 pb-24 lg:px-8">
        {scanId ? <ScanPage key={scanId} id={scanId} url={url} /> : project ? <ProjectPage key={project} name={project} /> : url.pathname === '/agents' ? <AgentsPage /> : url.pathname === '/how' ? <HowItWorks /> : <Home />}
      </main>
    </div>
  )
}
