// Shapes for the diagrams of "How it works".
const LINE = 'fill-none stroke-line-strong stroke-2'

export const Diagram = ({ label, width, height, children }: { label: string; width: number; height: number; children: React.ReactNode }) => (
  <div className="panel overflow-x-auto p-4">
    <svg viewBox={`0 0 ${width} ${height}`} className="w-full min-w-[900px]" role="img" aria-label={label}>
      <defs>
        <marker id="arrow" viewBox="0 0 8 8" refX="7" refY="4" markerWidth="5" markerHeight="5" orient="auto-start-reverse">
          <path d="M0 0 8 4 0 8Z" className="fill-line-strong" />
        </marker>
      </defs>
      {children}
    </svg>
  </div>
)

export const Arrow = ({ d, both, dashed }: { d: string; both?: boolean; dashed?: boolean }) => (
  <path d={d} className={LINE} strokeDasharray={dashed ? '3 5' : undefined} markerEnd="url(#arrow)" markerStart={both ? 'url(#arrow)' : undefined} />
)

export const Label = ({ x, y, children, anchor = 'middle', quiet }: { x: number; y: number; children: string; anchor?: 'start' | 'middle' | 'end'; quiet?: boolean }) => (
  <text x={x} y={y} textAnchor={anchor} className={quiet ? 'fill-muted text-[13px]' : 'fill-fg text-[15px] font-semibold'}>{children}</text>
)

export const Database = ({ x, y, w, h }: { x: number; y: number; w: number; h: number }) => (
  <g className="fill-raised stroke-accent stroke-2">
    <path d={`M${x} ${y} v${h} a${w / 2} 12 0 0 0 ${w} 0 v${-h}`} />
    <ellipse cx={x + w / 2} cy={y} rx={w / 2} ry="12" />
  </g>
)
