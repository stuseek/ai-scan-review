import { Flow } from './Flow'
import { Table } from './HowItWorks'

const ROWS = [
  ['Jobs', 'Run inside the API', 'Queue, with a limit per customer'],
  ['Opening a repository', 'Archive, no git clone. Nothing is executed. Deleted after the scan', 'Plus one container per scan. No keys inside, network only to allowed hosts'],
  ['Crash', 'Scan is marked as failed', 'Another worker takes the job'],
  ['Model limits', 'Per scan', 'Shared by all workers, budget per customer'],
  ['Storage', 'One SQLite file', 'Postgres, and file storage for logs'],
]

export function SystemDesign() {
  return (
    <div className="space-y-4">
      <p className="text-fg-2">The plan for many users. Now it is one process with SQLite and no queue.</p>
      <Flow
        label="Plan for many users. The browser calls the API. The API adds a job to the queue. A worker takes the job and opens the repository in its own container. Live events go from the worker back to the API and the browser. Results are saved in Postgres."
        first={{ name: 'Browser', text: 'Starts a scan, sees it live' }}
        loop={[
          { name: 'API', text: 'Checks access, adds a job' },
          { name: 'Queue', text: 'Holds jobs for free workers', main: true },
          { name: 'Workers', text: 'One container per scan' },
        ]}
        note="Live events"
        last={{ name: 'Postgres', text: 'Scans, findings, events' }}
      />
      <Table head={['Part', 'Now', 'For many users']} rows={ROWS.map(([part, now, later]) => [<b className="font-semibold">{part}</b>, now, later])} />
    </div>
  )
}
