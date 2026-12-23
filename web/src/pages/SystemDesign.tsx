import { Arrow, Database, Diagram, Label } from './shapes'

const box = 'fill-surface stroke-fg-2 stroke-2'
const WORKERS = [50, 150, 250]
const MIDDLE = 180

export const SystemDesign = () => (
  <Diagram width={1200} height={370} label="Plan for many users. The browser calls the API, the API puts a job into the queue, free workers take jobs. Every scan opens its repository in its own container. Results go to Postgres, live events go back through the API to the browser.">
    <rect x="75" y={MIDDLE - 42} width="120" height="84" rx="6" className={box} />
    <path d={`M75 ${MIDDLE - 22} h120`} className="stroke-fg-2 stroke-2" />
    <Label x={135} y={MIDDLE + 15}>Browser</Label>
    <Arrow both d={`M203 ${MIDDLE} H259`} />

    <rect x="267" y={MIDDLE - 30} width="100" height="60" rx="6" className={box} />
    <Label x={317} y={MIDDLE + 5}>API</Label>
    <Arrow d={`M375 ${MIDDLE} H431`} />

    {/* one cell is one scan */}
    {[0, 1, 2, 3, 4].map((i) => (
      <rect key={i} x={439 + i * 40} y={MIDDLE - 22} width="34" height="44" rx="3" className="beat fill-surface stroke-accent stroke-2" style={{ animationDelay: `${i * 0.8}s` }} />
    ))}
    <Label x={536} y={MIDDLE + 48}>Queue</Label>

    {WORKERS.map((y) => (
      <g key={y}>
        <Arrow d={`M641 ${MIDDLE} C685 ${MIDDLE} 673 ${y + 30} 717 ${y + 30}`} />
        <rect x="725" y={y} width="180" height="60" rx="6" className="fill-none stroke-accent stroke-2" strokeDasharray="6 5" />
        <path d={`M751 ${y + 19} h12 l5 5 h17 v18 h-34Z`} className={box} strokeLinejoin="round" />
        <Label x={797} y={y + 35} anchor="start">Repository</Label>
        <path d={`M913 ${y + 30} C957 ${y + 30} 945 ${MIDDLE} 975 ${MIDDLE}`} className="fill-none stroke-line-strong stroke-2" />
      </g>
    ))}
    <Label x={815} y={32}>Container per scan</Label>
    <Arrow d={`M975 ${MIDDLE} H997`} />
    <Database x={1005} y={MIDDLE - 28} w={120} h={56} />
    <Label x={1065} y={MIDDLE + 14}>Postgres</Label>

    <Arrow d={`M815 318 V346 H317 V${MIDDLE + 38}`} />
    <rect x="518" y="336" width="96" height="20" className="fill-surface" />
    <Label x={566} y={351} quiet>live events</Label>
  </Diagram>
)

export const NOW_AND_LATER = [
  ['Jobs', 'Run inside the API', 'Queue, with a limit per customer'],
  ['Opening a repository', 'Archive, no git clone. Nothing is executed. Deleted after the scan', 'Plus one container per scan. No keys inside, network only to allowed hosts'],
  ['Crash', 'Scan is marked as failed', 'Another worker takes the job'],
  ['Model limits', 'Per scan', 'Shared by all workers, budget per customer'],
  ['Storage', 'One SQLite file', 'Postgres, and file storage for logs'],
]
