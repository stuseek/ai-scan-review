import type { Meta } from '../api'

const ROW = 60 // height of one lane
const TOP = 130 // the lanes start here, under the lead bar
const LOOP = 10 // seconds, one pass of the animation

type NodeProps = { x: number; y: number; w: number; h?: number; title: string; note?: string; main?: boolean }

const Node = ({ x, y, w, h = 46, title, note, main }: NodeProps) => (
  <g>
    <rect x={x} y={y} width={w} height={h} rx="5" className={main ? 'fill-selected stroke-accent' : 'fill-raised stroke-line-strong'} />
    <text x={x + w / 2} y={y + h / 2 + (note ? -3 : 5)} textAnchor="middle" className="fill-fg text-[13px] font-semibold">{title}</text>
    {note && <text x={x + w / 2} y={y + h / 2 + 14} textAnchor="middle" className="fill-muted text-[11px]">{note}</text>}
  </g>
)

// A line with a dot that moves along it between two moments of the loop (0..1).
// Lines with the same moments run in parallel, like in a real scan.
function Flow({ d, from, to }: { d: string; from: number; to: number }) {
  const time = { dur: LOOP + 's', repeatCount: 'indefinite' }
  return (
    <g>
      <path d={d} fill="none" strokeWidth="1.5" className="stroke-line-strong" markerEnd="url(#arrow)" />
      <circle r="4.5" opacity="0" className="fill-accent motion-reduce:hidden">
        <animateMotion {...time} path={d} calcMode="linear" keyPoints="0;0;1;1" keyTimes={`0;${from};${to};1`} />
        <animate {...time} attributeName="opacity" calcMode="discrete" values="0;1;0" keyTimes={`0;${from};${to}`} />
      </circle>
    </g>
  )
}

const curve = (x1: number, y1: number, x2: number, y2: number) => `M${x1} ${y1} C${(x1 + x2) / 2} ${y1} ${(x1 + x2) / 2} ${y2} ${x2} ${y2}`

// Scanners and agents come from /api/meta, so new ones get their own lane.
export function Pipeline({ meta }: { meta: Meta }) {
  const specialists = meta.agents.filter((a) => a.role === 'specialist')
  const planner = meta.agents.find((a) => a.role === 'planner')!
  const lanes = Math.max(specialists.length, meta.scanners.length)
  const bottom = TOP + lanes * ROW - (ROW - 46)
  const middle = (TOP + bottom) / 2
  const lane = (i: number, count: number) => TOP + ((lanes - count) * ROW) / 2 + i * ROW
  const rules = (id: string) => meta.rules.filter((r) => r.scanner === id).length

  return (
    <div className="panel overflow-x-auto p-4">
      <svg viewBox={`0 0 1340 ${bottom + 50}`} className="w-full min-w-[1080px]" role="img"
        aria-label="Download, then all scanners in parallel, then iterations: the lead runs all specialists in parallel and the validator checks the result. The brainstormer adds iterations when the lead has no ideas. At the end come the plan and the report.">
        <defs>
          <marker id="arrow" viewBox="0 0 8 8" refX="7" refY="4" markerWidth="7" markerHeight="7" orient="auto"><path d="M0 0 8 4 0 8Z" className="fill-line-strong" /></marker>
        </defs>
        {[
          [70, '1. Download'],
          [285, `2. ${meta.scanners.length} scanners at once`],
          [560, `3. ${specialists.length} agents at once`],
          [780, '4. Validate'],
          [955, '5. New ideas'],
          [1120, '6. Plan'],
          [1270, '7. Report'],
        ].map(([x, label]) => <text key={label} x={x} y="14" textAnchor="middle" className="fill-muted text-xs">{label}</text>)}

        {meta.scanners.map((s, i) => {
          const y = lane(i, meta.scanners.length) + 23
          return (
            <g key={s.id}>
              <Flow d={curve(130, middle, 200, y)} from={0.02} to={0.1} />
              <Flow d={curve(370, y, 440, 57)} from={0.18} to={0.27} />
            </g>
          )
        })}
        {specialists.map((a, i) => {
          const y = lane(i, specialists.length) + 23
          return (
            <g key={a.id}>
              <Flow d={`M455 84 V${y - 8} Q455 ${y} 463 ${y} H475`} from={0.32} to={0.42} />
              <Flow d={`M645 ${y} H720`} from={0.54} to={0.6} />
            </g>
          )
        })}
        <Flow d={`M780 ${TOP} V84`} from={0.64} to={0.69} />
        <Flow d={`M930 84 V${middle - 30}`} from={0.7} to={0.74} />
        <Flow d={`M980 ${middle - 30} V84`} from={0.77} to={0.81} />
        <Flow d={`M1095 84 V${middle - 30}`} from={0.83} to={0.87} />
        <Flow d={`M1145 ${middle - 30} V84`} from={0.89} to={0.93} />
        <Flow d={`M1270 84 V${middle - 30}`} from={0.94} to={0.99} />

        {/* the part that repeats */}
        <path d={`M455 ${bottom + 12} v8 H1025 v-8`} fill="none" strokeWidth="1.5" className="stroke-accent" />
        <text x="740" y={bottom + 40} textAnchor="middle" className="fill-fg-2 text-xs">Repeats: the iterations you set, then extra ones with the Brainstormer while it has ideas</text>

        <Node x={10} y={middle - 30} w={120} h={60} title="GitHub repo" note="read, never run" />
        {meta.scanners.map((s, i) => (
          <Node key={s.id} x={200} y={lane(i, meta.scanners.length)} w={170} title={s.name} note={rules(s.id) ? rules(s.id) + ' rules' : 'OSV.dev advisories'} />
        ))}
        <Node main x={440} y={30} w={890} h={54} title="Lead agent" note="plans each iteration from what is known, says when it has no ideas left, writes the report" />
        {specialists.map((a, i) => (
          <Node key={a.id} x={475} y={lane(i, specialists.length)} w={170} title={a.name} note={'OWASP ' + (a.owasp.match(/A\d\d/g) ?? []).join(', ')} />
        ))}
        <Node x={720} y={TOP} w={120} h={bottom - TOP} title="Validator" note="tries to refute" />
        <Node x={885} y={middle - 30} w={140} h={60} title="Brainstormer" note="if the lead is stuck" />
        <Node x={1055} y={middle - 30} w={130} h={60} title={planner.name} note="where to test" />
        <Node main x={1210} y={middle - 30} w={120} h={60} title="Report" note="top 3, next steps" />
      </svg>
    </div>
  )
}
