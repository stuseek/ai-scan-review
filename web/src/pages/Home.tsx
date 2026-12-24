import { useState } from 'react'
import type { Meta, ScanSummary } from '../api'
import { useApi } from '../hooks'
import { Link } from '../router'
import { DemoTag, Empty, ErrorText, Section, Severity, Status, projectUrl, repoName, usePages } from '../ui'
import { KeyForm } from './KeyForm'
import { ScanForm } from './ScanForm'

export function Home() {
  const scans = useApi<ScanSummary[]>('/scans')
  const [keys, setKeys] = useState(0)
  const meta = useApi<Meta>('/meta', keys)

  // a project is all scans of one repository, the newest scan is first
  const byRepo = new Map<string, ScanSummary[]>()
  for (const scan of scans.data ?? []) {
    const repo = repoName(scan.repoUrl).toLowerCase()
    byRepo.set(repo, [...(byRepo.get(repo) ?? []), scan])
  }
  const projects = [...byRepo.values()]
  const { shown, pager } = usePages(projects, 20)

  return (
    <div className="mx-auto max-w-[1080px] space-y-10 py-4">
      <div>
        {meta.data && !meta.data.agentsEnabled && <KeyForm demoId={scans.data?.find((s) => s.settings.demo)?.id} onDone={() => setKeys(keys + 1)} />}
        <h1 className="mb-4 text-2xl font-semibold">Add a project</h1>
        {meta.data && <ScanForm agents={meta.data.agentsEnabled} />}
      </div>
      <Section title="Projects">
        {scans.error && <ErrorText>{scans.error}</ErrorText>}
        <div className="panel overflow-x-auto">
          {scans.data && !projects.length && <Empty>No projects yet.</Empty>}
          {!!projects.length && (
            <table className="min-w-[720px]">
              <thead><tr><th>Project</th><th>Risk</th><th className="text-right">Open findings</th><th>Last scan</th><th className="text-right">Scans</th></tr></thead>
              <tbody>
                {shown.map((list) => {
                  const last = list[0]
                  const done = list.find((s) => s.status === 'done')
                  return (
                    <tr key={last.id}>
                      <td><Link to={projectUrl(last.repoUrl)} className="text-sm font-semibold text-accent hover:underline">{repoName(last.repoUrl)}</Link>{last.settings.demo && <span className="ml-2"><DemoTag /></span>}</td>
                      <td>{done?.risk ? <Severity value={done.risk} /> : '—'}</td>
                      <td className="numeric">{done?.stats?.open ?? '—'}</td>
                      <td><span className="flex flex-wrap items-center gap-2"><Status value={last.status} /><span className="text-muted">{new Date(last.createdAt).toLocaleString()}</span></span></td>
                      <td className="text-right whitespace-nowrap">{list.length}</td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          )}
          {pager}
        </div>
      </Section>
    </div>
  )
}
