import { readFileSync, writeFileSync } from 'node:fs'
import { parseArgs } from 'node:util'
import { gt } from 'semver'

import { LOCKFILE, MANIFEST, fail, isSemanticVersion, readLockfile } from './utils'

const main = () => {
  const { positionals } = parseArgs({ allowPositionals: true })
  const version = positionals[0]
  if (positionals.length !== 1 || version === undefined) {
    return fail('usage: bump-version <version>')
  }
  if (!isSemanticVersion(version)) {
    return fail(`${JSON.stringify(version)} is not a semantic version`)
  }
  if (version === '0.0.0') {
    return fail('0.0.0 is the placeholder, not a release version')
  }

  const text = readFileSync(MANIFEST, 'utf8')
  const current = JSON.parse(text).version as string
  if (!isSemanticVersion(current)) {
    return fail(`package.json has an invalid version: ${JSON.stringify(current)}`)
  }
  if (!gt(version, current)) {
    return fail(`${version} must come after the current package version ${current}`)
  }

  const lockfile = readLockfile(current)
  lockfile.version = version
  lockfile.packages[''].version = version

  // Patch the version directly to preserve the manifest's formatting.
  writeFileSync(MANIFEST, text.replace(/("version":\s*)"[^"]*"/, `$1"${version}"`))
  writeFileSync(LOCKFILE, `${JSON.stringify(lockfile, null, 2)}\n`)

  console.log(`package.json and package-lock.json: ${version}`)
}

main()
