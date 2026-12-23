const AGENTS = [
  { name: 'Lead', gets: 'everything', gives: 'tasks' },
  { name: 'Specialists', gets: 'known issues', gives: 'new issues' },
  { name: 'Validator', gets: 'new issues', gives: 'verdicts' },
  { name: 'Brainstormer', gets: 'everything', gives: 'new ideas' },
]

// Agents do not talk to each other: the app reads and writes the memory for them.
export function SharedMemory() {
  return (
    <figure className="panel memory">
      <ul>
        {AGENTS.map((a) => (
          <li key={a.name}>
            <strong>{a.name}</strong>
            <span><b aria-label="gets">↑</b>{a.gets}</span>
            <span><b aria-label="gives">↓</b>{a.gives}</span>
          </li>
        ))}
      </ul>
      <figcaption><strong>Shared memory</strong>findings, verdicts, files read, finished tasks</figcaption>
    </figure>
  )
}
