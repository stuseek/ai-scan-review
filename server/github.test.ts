import { expect, it } from 'vitest'
import { GITHUB_URL } from './github.js'

it('accepts only repositories on github.com', () => {
  for (const url of ['https://github.com/a/b', 'https://github.com/a-b/c.js', 'https://github.com/a/b.git', 'https://github.com/a/b/', 'https://github.com/a/.github']) expect(url).toMatch(GITHUB_URL)
  for (const url of ['http://github.com/a/b', 'https://github.com/a', 'https://github.com/../..', 'https://github.com/a/..', 'https://github.com/a/..git/', 'https://github.com/a/.git', 'https://github.com@evil.com/a/b', 'https://github.com.evil.com/a/b', 'https://github.com/a/b/tree/main']) expect(url).not.toMatch(GITHUB_URL)
})
