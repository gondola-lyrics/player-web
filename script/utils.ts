import { readFileSync } from 'node:fs'
import { basename, resolve } from 'node:path'
import { parse } from 'semver'

interface Lockfile {
  version: string
  packages: {
    '': { version: string }
  }
}

export const PACKAGE_ROOT = resolve(import.meta.dirname, '..')

export const REPO_ROOT = PACKAGE_ROOT

export const MANIFEST = resolve(PACKAGE_ROOT, 'package.json')
export const LOCKFILE = resolve(PACKAGE_ROOT, 'package-lock.json')

const SCRIPT_NAME = basename(process.argv[1] ?? 'script', '.ts')

/**
 * Reports an error with the script name and exits with status 1.
 */
export const fail: (reason: string) => never = (reason) => {
  console.error(`${SCRIPT_NAME}: ${reason}`)
  process.exit(1)
}

/**
 * Accepts canonical SemVer, including build metadata, so manifest versions match release tags.
 */
export const isSemanticVersion = (version: string): boolean => {
  const parsed = parse(version)
  if (parsed === null) {
    return false
  }
  const canonical = parsed.build.length === 0 ? parsed.version : `${parsed.version}+${parsed.build.join('.')}`
  return version === canonical
}

/**
 * Requires matching version records before a release can update or publish the package.
 */
export const readLockfile = (version: string): Lockfile => {
  const lockfile = JSON.parse(readFileSync(LOCKFILE, 'utf8')) as Lockfile
  if (lockfile.version !== version || lockfile.packages?.['']?.version !== version) {
    return fail('package-lock.json versions do not match package.json')
  }
  return lockfile
}
