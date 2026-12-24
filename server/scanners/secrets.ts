import { basename } from 'node:path'
import type { Finding, Rule } from '../types.js'
import { fingerprint, matchRules } from './files.js'

export const secretRules: Rule[] = [
  { id: 'aws-access-key', title: 'AWS access key in code', severity: 'critical', pattern: /\b(AKIA|ASIA)[0-9A-Z]{16}\b/, fix: 'Revoke the key in AWS IAM and load it from a secret manager or env.' },
  { id: 'github-token', title: 'GitHub token in code', severity: 'critical', pattern: /\bgh[pousr]_[A-Za-z0-9]{36,}\b/, fix: 'Revoke the token in GitHub settings and load it from env.' },
  { id: 'private-key', title: 'Private key in the repository', severity: 'critical', pattern: /-----BEGIN (RSA |EC |DSA |OPENSSH )?PRIVATE KEY-----/, fix: 'Treat the key as leaked: rotate it and remove it from git history.' },
  { id: 'stripe-key', title: 'Stripe live secret key', severity: 'critical', pattern: /\b[sr]k_live_[0-9a-zA-Z]{20,}\b/, fix: 'Roll the key in the Stripe dashboard and load it from env.' },
  { id: 'slack-token', title: 'Slack token in code', severity: 'high', pattern: /\bxox[abprs]-[0-9A-Za-z-]{10,}\b/, fix: 'Revoke the token in Slack and load it from env.' },
  { id: 'google-api-key', title: 'Google API key in code', severity: 'high', pattern: /\bAIza[0-9A-Za-z_-]{35}\b/, fix: 'Restrict or rotate the key in Google Cloud console.' },
  { id: 'hardcoded-secret', title: 'Hardcoded password or secret', severity: 'medium', pattern: /\b(password|passwd|secret|api_?key|access_?token|auth_?token)\b["']?\s*[:=]\s*["'][^"'\s]{8,}["']/i, fix: 'Move the value to env or a secret manager. If it is real, rotate it.' },
]

const ENV_FILE = /^\.env(\.(?!example|sample|template)[\w-]+)?$/

// Keeps only the first 4 characters of a secret, so we never store or send the full value.
function mask(line: string, rule: Rule) {
  if (rule.id === 'private-key') return line // the header line is not secret
  return line.replace(new RegExp(rule.pattern, rule.pattern.flags + 'g'), (match) => {
    const quoted = match.match(/(["'])([^"']+)\1$/) // password = "value"
    if (quoted) return match.replace(quoted[2], quoted[2].slice(0, 4) + '****')
    return match.slice(0, 4) + '****' // AKIA..., ghp_...
  })
}

// Used on everything the agents read, so secret values never reach the model.
export function maskSecrets(text: string) {
  return text
    .split('\n')
    .map((line) => secretRules.reduce((masked, rule) => mask(masked, rule), line))
    .join('\n')
}

export async function scanSecrets(dir: string, files: string[]) {
  const textFiles = files.filter((f) => !/(package-lock\.json|yarn\.lock|pnpm-lock\.yaml)$/.test(f))
  const findings = await matchRules(dir, textFiles, secretRules, 'secret')
  for (const f of findings) {
    f.snippet = mask(f.snippet!, secretRules.find((r) => r.id === f.rule)!)
  }

  for (const file of files.filter((f) => ENV_FILE.test(basename(f)))) {
    findings.push({
      id: fingerprint('secret', 'env-file', file),
      category: 'secret',
      rule: 'env-file',
      title: '.env file committed to the repository',
      severity: 'high',
      file,
      fix: 'Remove the file from git, add .env to .gitignore and rotate the values inside.',
    } satisfies Finding)
  }
  return findings
}
