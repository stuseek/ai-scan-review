import { Flow } from './Flow'
import { Table } from './HowItWorks'

const ROWS = [
  ['Scan jobs', 'A scan starts inside the API process. One scan per repository at a time.', 'The API only adds a job to the queue. Workers take jobs when they are free. Each customer has a limit, so a big one does not block the others.'],
  ['Opening a repository', 'The code comes as an archive, without git clone, so git hooks never run. Links are not unpacked, sizes are limited, nothing from the repository is executed. The folder is deleted after the scan.', 'The same, plus a new container for every scan: limits on CPU, memory and time, and network only to GitHub, OSV.dev and the model. Keys stay outside, a proxy adds them to the requests. Private code is read with a short-lived, read-only token for one repository.'],
  ['Restart or crash', 'The running scan is marked as failed. The user starts it again.', 'The job goes back to the queue and another worker takes it. After a few failures it waits for a person to look at it.'],
  ['Model limits', 'Limits on steps, tasks and iterations in each scan.', 'All workers share one request limit, and each customer has a budget.'],
  ['Live progress', 'Every event is saved first, then sent to the browser. After a lost connection the browser continues from the last event.', 'The same. Workers publish events, and any copy of the API can send them.'],
  ['Storage', 'One SQLite file.', 'Postgres for scans and findings. File storage for agent logs, because they are big.'],
]

export function SystemDesign() {
  return (
    <div className="space-y-4">
      <p className="max-w-[80ch] text-fg-2">
        This demo is one process with SQLite and no queue. That is enough for one user, and it starts with one command.
        The diagram is the plan for many users, not what runs now.
      </p>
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
