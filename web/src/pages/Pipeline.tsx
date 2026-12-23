import type { Meta } from '../api'
import { Arrow, Database, Diagram, Label } from './shapes'

const AXIS = 130 // the main line: scanners, Lead, report
const LEAD = 410
const RING = 160 // radius of the loop, it hangs under the Lead
const MIDDLE = AXIS + RING

// A point on the loop. 0 is the Lead, then clockwise in degrees.
const onRing = (angle: number) => ({ x: LEAD + RING * Math.sin((angle * Math.PI) / 180), y: MIDDLE - RING * Math.cos((angle * Math.PI) / 180) })
const Arc = ({ from, to }: { from: number; to: number }) => {
  const [a, b] = [onRing(from), onRing(to)]
  return <Arrow d={`M${a.x} ${a.y} A${RING} ${RING} 0 0 1 ${b.x} ${b.y}`} />
}

// An agent. The Lead is filled. With "step" it lights up in turn, the same step means the same time.
const Agent = ({ x, y, r = 22, lead, step }: { x: number; y: number; r?: number; lead?: boolean; step?: number }) => (
  <circle cx={x} cy={y} r={r} className={`stroke-accent stroke-2 ${lead ? 'fill-accent' : 'fill-surface'} ${step === undefined ? '' : 'beat'}`} style={{ animationDelay: `${step}s` }} />
)

const Rule = ({ x, y, size, step }: { x: number; y: number; size: number; step?: number }) => (
  <rect x={x - size / 2} y={y - size / 2} width={size} height={size} rx="3" className={`fill-surface stroke-fg-2 stroke-2 ${step === undefined ? '' : 'beat'}`} style={{ animationDelay: `${step}s` }} />
)

// Scanners and specialists come from /api/meta, so a new one appears here by itself.
export function Pipeline({ meta }: { meta: Meta }) {
  const specialists = meta.agents.filter((a) => a.role === 'specialist')
  const gap = 64 / (specialists.length - 1) // degrees between two specialists
  const scannerY = (i: number) => AXIS + (i - (meta.scanners.length - 1) / 2) * 34
  const after = [
    { name: 'Deduplicate', lead: true },
    { name: 'Retest plan' },
    { name: 'Report', lead: true },
    { name: 'Fix', optional: true },
    { name: 'Check', optional: true },
  ]
  const afterX = (i: number) => 676 + i * 112

  return (
    <Diagram width={1200} height={500} label="Rule scanners give findings to the Lead. Then a loop: the Lead gives tasks to specialists that work in parallel, repeated findings are dropped, the Validator checks the rest, and the Lead plans again. All of them use one shared memory. The Brainstormer helps when the Lead has no ideas. After the loop: merge duplicates, retest plan, report. On request: fix, and check of the fix.">
      {/* before the loop */}
      <Label x={187} y={scannerY(0) - 30} anchor="end">Deterministic scanners</Label>
      {meta.scanners.map((s, i) => (
        <g key={s.id}>
          <Rule x={175} y={scannerY(i)} size={24} />
          <Label x={152} y={scannerY(i) + 5} anchor="end" quiet>{s.name}</Label>
        </g>
      ))}
      <Arrow d={`M197 ${AXIS} H${LEAD - 50}`} />

      {/* the loop */}
      <Arc from={19} to={46} />
      <Arc from={134} to={171} />
      <Arc from={189} to={259} />
      <Arc from={281} to={341} />
      <Agent lead x={LEAD} y={AXIS} r={42} />
      <text x={LEAD} y={AXIS + 7} textAnchor="middle" className="fill-accent-fg text-[19px] font-semibold">Lead</text>
      {specialists.map((a, i) => {
        const { x, y } = onRing(58 + i * gap)
        return (
          <g key={a.id}>
            <Agent x={x} y={y} r={14} step={1} />
            <Label x={x + 24} y={y + 5} anchor="start" quiet>{a.name}</Label>
          </g>
        )
      })}
      <Label x={LEAD + RING} y={MIDDLE + 126} anchor="start">AI specialists</Label>
      <Rule x={LEAD} y={MIDDLE + RING} size={34} step={2} />
      <Label x={LEAD} y={MIDDLE + RING + 40}>Drop repeats</Label>
      <Agent x={LEAD - RING} y={MIDDLE} step={3} />
      <Label x={LEAD - RING - 34} y={MIDDLE + 5} anchor="end">Validator</Label>

      {/* everybody uses the memory */}
      <Database x={LEAD - 60} y={MIDDLE - 28} w={120} h={56} />
      <Label x={LEAD} y={MIDDLE + 5}>Shared</Label>
      <Label x={LEAD} y={MIDDLE + 23}>memory</Label>
      <Arrow both d={`M${LEAD} ${AXIS + 50} V${MIDDLE - 48}`} />
      <Arrow both d={`M${LEAD + 68} ${MIDDLE} H${LEAD + RING - 22}`} />
      <Arrow both d={`M${LEAD - 68} ${MIDDLE} H${LEAD - RING + 30}`} />
      <Arrow both d={`M${LEAD} ${MIDDLE + 48} V${MIDDLE + RING - 25}`} />

      <Agent x={LEAD} y={34} r={16} />
      <Label x={LEAD + 28} y={39} anchor="start">Brainstormer</Label>
      <Arrow dashed d={`M${LEAD} 56 V${AXIS - 48}`} />

      {/* after the loop */}
      <Arrow d={`M${LEAD + 50} ${AXIS} H${afterX(0) - 30}`} />
      {after.map(({ name, lead, optional }, i) => (
        <g key={name}>
          {i > 0 && <Arrow dashed={optional} d={`M${afterX(i - 1) + 30} ${AXIS} H${afterX(i) - 30}`} />}
          <Agent lead={lead} x={afterX(i)} y={AXIS} />
          <Label x={afterX(i)} y={AXIS + 48}>{name}</Label>
        </g>
      ))}

      {/* legend */}
      <Agent lead x={842} y={MIDDLE + RING} r={8} />
      <Label x={858} y={MIDDLE + RING + 5} anchor="start" quiet>Lead</Label>
      <Agent x={918} y={MIDDLE + RING} r={8} />
      <Label x={934} y={MIDDLE + RING + 5} anchor="start" quiet>other AI agents</Label>
      <Rule x={1058} y={MIDDLE + RING} size={15} />
      <Label x={1074} y={MIDDLE + RING + 5} anchor="start" quiet>code, no AI</Label>
    </Diagram>
  )
}
