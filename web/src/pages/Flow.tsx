export type Step = { name: string; text: string; list?: string; main?: boolean }

// One line of steps. The middle ones are a loop: a line goes back from the last of them to the first.
export function Flow({ label, first, loop, note, last }: { label: string; first: Step; loop: Step[]; note: string; last: Step }) {
  return (
    <div className="panel flow" role="img" aria-label={label}>
      <StepText {...first} />
      <div className="flow-loop">
        {loop.map((step) => <StepText key={step.name} {...step} />)}
        <p className="flow-note">{note}</p>
      </div>
      <StepText {...last} />
    </div>
  )
}

const StepText = ({ name, text, list, main }: Step) => (
  <div className={main ? 'flow-main' : ''}>
    <strong>{name}</strong>
    {text}
    {list && <p>{list}</p>}
  </div>
)
