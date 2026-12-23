import { Arrow, Database, Diagram, Label } from './shapes'

const box = 'fill-surface stroke-fg-2 stroke-2'
const MIDDLE = 230
const SCANS = [-80, 0, 80] // centers of the containers, from the middle

export const SystemDesign = () => (
  <Diagram width={1200} height={440} label="Plan for many users. The browser calls the API, the API puts a job into the queue. Every scan runs in its own container. Containers reach Claude, GitHub and OSV.dev only through a proxy that holds the keys. Scans, findings and events go to Postgres, full agent logs go to object storage. Live events go back through the API to the browser.">
    <rect x="75" y={MIDDLE - 42} width="120" height="84" rx="6" className={box} />
    <path d={`M75 ${MIDDLE - 22} h120`} className="stroke-fg-2 stroke-2" />
    <Label x={135} y={MIDDLE + 15}>Browser</Label>
    <Arrow both d={`M203 ${MIDDLE} H259`} />

    <rect x="267" y={MIDDLE - 30} width="100" height="60" rx="6" className={box} />
    <Label x={317} y={MIDDLE + 5}>API</Label>
    <Arrow d={`M375 ${MIDDLE} H431`} />

    {/* one cell is one scan */}
    {[0, 1, 2, 3, 4].map((i) => <rect key={i} x={439 + i * 40} y={MIDDLE - 22} width="34" height="44" rx="3" className="fill-surface stroke-accent stroke-2" />)}
    <Label x={536} y={MIDDLE + 48}>Queue</Label>

    {SCANS.map((offset, i) => {
      const y = MIDDLE + offset
      return (
        <g key={offset}>
          <Arrow d={`M641 ${MIDDLE} C685 ${MIDDLE} 673 ${y} 717 ${y}`} />
          <rect x="725" y={y - 28} width="180" height="56" rx="6" className="fill-none stroke-accent stroke-2" strokeDasharray="6 5" />
          <path d={`M771 ${y - 11} h12 l5 5 h17 v18 h-34Z`} className={box} strokeLinejoin="round" />
          <Label x={817} y={y + 5} anchor="start">{`Scan ${i + 1}`}</Label>
          <path d={`M913 ${y} C945 ${y} 925 ${MIDDLE} 957 ${MIDDLE}`} className="fill-none stroke-line-strong stroke-2" />
        </g>
      )
    })}
    <Label x={831} y={368} anchor="start" quiet>a container per scan</Label>

    {/* the only way out of a container */}
    <Arrow both d={`M815 ${MIDDLE - 116} V82`} />
    <rect x="765" y="30" width="100" height="44" rx="6" className={box} />
    <Label x={815} y={57}>Proxy</Label>
    <Arrow both d="M873 52 H997" />
    <Label x={1005} y={57} anchor="start">Claude, GitHub, OSV.dev</Label>

    <Arrow d={`M957 ${MIDDLE} C980 ${MIDDLE} 965 ${MIDDLE - 65} 997 ${MIDDLE - 65}`} />
    <Database x={1005} y={MIDDLE - 88} w={130} h={46} />
    <Label x={1070} y={MIDDLE - 55}>Postgres</Label>
    <Label x={1070} y={MIDDLE - 8} quiet>scans, findings, events</Label>

    <Arrow d={`M957 ${MIDDLE} C980 ${MIDDLE} 965 ${MIDDLE + 65} 997 ${MIDDLE + 65}`} />
    <Database x={1005} y={MIDDLE + 42} w={130} h={46} />
    <Label x={1070} y={MIDDLE + 75}>Object storage</Label>
    <Label x={1070} y={MIDDLE + 122} quiet>agent logs</Label>

    <Arrow d={`M815 ${MIDDLE + 116} V400 H317 V${MIDDLE + 38}`} />
    <rect x="518" y="390" width="96" height="20" className="fill-surface" />
    <Label x={566} y={405} quiet>live events</Label>
  </Diagram>
)

export const NOW_AND_LATER = [
  ['Jobs', 'Run inside the API', 'Queue, with a limit per customer'],
  ['Opening a repository', 'Archive, no git clone. Nothing is executed. Deleted after the scan', 'Plus one container per scan'],
  ['Keys and network', 'Key in .env', 'Only the proxy has keys. It also keeps the model limits and the budget of each customer'],
  ['Crash', 'Scan is marked as failed', 'Another worker takes the job'],
  ['Findings', 'JSON in one SQLite column', 'Postgres table, one row per finding'],
  ['Events', 'SQLite, saved and then sent to the browser', 'Postgres jsonb, split by month, old months are deleted'],
  ['Agent logs', 'Full JSON in SQLite', 'Compressed JSON in object storage. Postgres has the link, tokens and cost'],
]
