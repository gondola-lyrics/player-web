import { execFileSync } from 'node:child_process'
import { existsSync, readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { parseArgs } from 'node:util'

import { MANIFEST, PACKAGE_ROOT, REPO_ROOT, fail, isSemanticVersion, readLockfile } from './utils'

type Manifest = {
  version: string
  main?: string
  module?: string
  types?: string
  exports?: unknown
}

const TAG_PREFIX = 'v'

const CHANGE_LOG = resolve(PACKAGE_ROOT, 'CHANGELOG.md')

const run = (command: string, args: string[], cwd = PACKAGE_ROOT) => {
  try {
    execFileSync(command, args, { cwd, stdio: 'inherit' })
  } catch (error) {
    fail(`\`${[command, ...args].join(' ')}\` failed: ${error instanceof Error ? error.message : String(error)}`)
  }
}

const runScript = (script: string, args: string[]) => {
  runNpm(['run', script, '--', ...args])
}

const runNpm = (args: string[]) => {
  const execpath = process.env.npm_execpath ?? fail('run this through `npm run`, which tells the script where npm lives')
  run(process.execPath, [execpath, ...args])
}

const runGit = (args: string[]): string => {
  return execFileSync('git', args, { cwd: REPO_ROOT, encoding: 'utf8' }).trim()
}

/**
 * Requires a clean tree so the release can be reproduced from a commit.
 */
const checkWorktree = () => {
  const status = runGit(['status', '--porcelain'])
  if (status !== '') {
    fail(`the worktree has uncommitted changes:\n${status}`)
  }
}

const checkPackageVersion = (version: string) => {
  if (!isSemanticVersion(version)) {
    fail(`the package version ${JSON.stringify(version)} is not a semantic version`)
  }
  if (version === '0.0.0') {
    fail('the package version is still the 0.0.0 placeholder')
  }
}

/**
 * Visits nested export conditions so every generated entry point can be checked.
 */
const collectTargets = (node: unknown, targets: Set<string>) => {
  if (typeof node === 'string') {
    if (node.startsWith('./')) {
      targets.add(node)
    }
    return
  }
  if (node !== null && typeof node === 'object') {
    for (const value of Object.values(node)) {
      collectTargets(value, targets)
    }
  }
}

const checkArtifacts = (manifest: Manifest) => {
  const targets = new Set<string>()
  collectTargets(manifest.exports, targets)
  for (const entry of [manifest.main, manifest.module, manifest.types]) {
    if (entry !== undefined) {
      targets.add(entry)
    }
  }

  const missing = [...targets].filter((target) => {
    const path = resolve(PACKAGE_ROOT, target)
    return !existsSync(path)
  })

  if (missing.length > 0) {
    fail(`the build left these paths missing: ${missing.join(', ')}`)
  }
}

/**
 * Local publishing requires `--skip-check-ci`.
 * `--only-check` stops after verifying the build artifacts.
 */
const commandPublish = (onlyCheck: boolean, skipCheckCi: boolean) => {
  const manifest = JSON.parse(readFileSync(MANIFEST, 'utf8')) as Manifest

  checkPackageVersion(manifest.version)
  readLockfile(manifest.version)
  checkWorktree()

  if (!onlyCheck && !skipCheckCi && !process.env.CI) {
    fail('publish runs in CI; pass --skip-check-ci to publish from a local machine')
  }

  runScript('check', [])
  runScript('build', [])
  checkArtifacts(manifest)
  checkWorktree()

  if (onlyCheck) {
    console.log(`release: ${manifest.version} is ready; stopped before publishing`)
    return
  }
  runNpm(['publish'])
  console.log(`release: published ${manifest.version}`)
}

/**
 * Records the version and changelog in the tagged commit so published artifacts remain reproducible.
 */
const commandBump = (version: string | undefined) => {
  if (version === undefined) {
    return fail('usage: release bump <version>')
  }
  if (!isSemanticVersion(version)) {
    fail(`${JSON.stringify(version)} is not a semantic version`)
  }
  if (version === '0.0.0') {
    fail('0.0.0 is the placeholder, not a release version')
  }

  const tag = `${TAG_PREFIX}${version}`
  if (runGit(['tag', '--list', tag]) !== '') {
    fail(`tag ${tag} already exists`)
  }

  // Reject duplicate sections up front to keep the version and changelog in sync.
  if (existsSync(CHANGE_LOG) && readFileSync(CHANGE_LOG, 'utf8').includes(`## v${version} (`)) {
    fail(`CHANGELOG.md already has a section for ${version}`)
  }
  checkWorktree()

  // Check release order before writing either version file.
  runScript('build-change-log', [version, '--check-bump'])

  runScript('bump-version', [version])
  runScript('build-change-log', [version])

  run('git', ['add', 'package.json', 'package-lock.json', 'CHANGELOG.md'])
  run('git', ['commit', '-m', `release: v${version}`])
  run('git', ['tag', tag])
  console.log(`release: tagged ${tag}; the release commit and tag are ready`)
}

const main = () => {
  const { positionals, values } = parseArgs({
    allowPositionals: true,
    options: {
      'only-check': { type: 'boolean', default: false },
      'skip-check-ci': { type: 'boolean', default: false },
    },
  })
  const [command, version] = positionals

  switch (command) {
    case 'bump':
      if (positionals.length !== 2 || values['only-check'] || values['skip-check-ci']) {
        return fail('usage: release bump <version>; publish flags cannot be used with bump')
      }
      return commandBump(version)
    case 'publish':
      if (positionals.length !== 1) {
        return fail('usage: release publish [--only-check] [--skip-check-ci]')
      }
      return commandPublish(values['only-check'], values['skip-check-ci'])
    default:
      fail('usage: release <bump <version> | publish [--only-check] [--skip-check-ci]>')
  }
}

main()
