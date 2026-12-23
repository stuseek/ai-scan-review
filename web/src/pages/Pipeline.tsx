import type { AgentInfo, Meta } from '../api'
import { Flow } from './Flow'

// Names come from /api/meta, so a new scanner or agent appears here by itself.
export function Pipeline({ meta }: { meta: Meta }) {
  const names = (role: AgentInfo['role']) => meta.agents.filter((agent) => agent.role === role).map((agent) => agent.name).join(', ')
  const scanners = meta.scanners.map((scanner) => scanner.name).join(', ')
  const specialists = names('specialist')
  const lead = names('lead')
  const validator = names('validator')
  const brainstormer = names('brainstormer')

  const label = [
    'The GitHub repository is downloaded and read without running the code.',
    `Rule scanners run in parallel without AI (${scanners}).`,
    `The ${lead} reviews their findings and chooses AI specialists for each iteration (${specialists}).`,
    `The selected specialists work in parallel. The ${validator} tries to refute their findings. All results go to the shared memory, and the ${lead} plans the next iteration from it.`,
    `If the ${lead} runs out of ideas, the ${brainstormer} takes over and gives out new tasks.`,
    `After the loop, the ${names('planner')} writes where to test each issue in the running app.`,
    `The ${lead} merges duplicates and reports the top 3 risks and next steps.`,
  ].join(' ')

  return (
    <Flow
      label={label}
      first={{ name: 'Rule scanners', text: 'No AI, in parallel', list: scanners }}
      loop={[
        { name: `${lead} agent`, text: 'Picks agents each time', list: `Out of ideas? The ${brainstormer} takes over`, main: true },
        { name: 'AI specialists', text: 'Work in parallel', list: specialists },
        { name: validator, text: 'Tries to refute findings' },
      ]}
      note="Shared memory, next iteration"
      last={{ name: 'Report', text: 'Top 3 risks and next steps' }}
    />
  )
}
