import { createHash } from 'node:crypto'
import { cpSync, lstatSync, mkdirSync, readdirSync, readlinkSync, realpathSync } from 'node:fs'
import { basename, dirname, join, resolve } from 'node:path'
import type { Installation, Registry } from './registry.js'

export function realPath(path: string): string | undefined {
  try {
    return realpathSync(path)
  } catch {
    return undefined
  }
}

// Resolve directory aliases but never use the final link's target as a
// destination for writes or removals. Also handle missing child directories.
export function directoryKey(dir: string): string {
  const absolute = resolve(dir)
  const real = realPath(absolute)
  if (real) return real
  const parent = dirname(absolute)
  if (parent === absolute) return absolute
  return join(directoryKey(parent), basename(absolute))
}

export function installScope(global: boolean, projectDir: string): string {
  return global ? 'global' : directoryKey(projectDir)
}

export function validSkillName(name: string): boolean {
  return !!name && name !== '.' && name !== '..' && !/[/\\\0]/.test(name) && name !== '__proto__'
}

// Reserve the new directory atomically. Some Node versions apply
// errorOnExist to the root as well, so only copy into absent children.
export function copySkillDirectory(source: string, destination: string): void {
  const children = readdirSync(source)
  mkdirSync(destination)
  for (const child of children) {
    cpSync(join(source, child), join(destination, child), {
      recursive: true, force: false, errorOnExist: true, verbatimSymlinks: true,
    })
  }
}

// Detect replacements, edits and extra files without reading arbitrary file
// contents. A link owns only the directory entry, never its changing source.
export function entryIdentity(path: string): string {
  const hash = createHash('sha256')
  function visit(file: string) {
    const stat = lstatSync(file, { bigint: true })
    hash.update(JSON.stringify([
      basename(file), String(stat.dev), String(stat.ino), String(stat.birthtimeNs),
      String(stat.ctimeNs), String(stat.mtimeNs), String(stat.size), String(stat.mode),
      stat.isSymbolicLink() ? readlinkSync(file) : null,
    ]))
    if (stat.isDirectory()) {
      for (const child of readdirSync(file).sort()) visit(join(file, child))
    }
  }
  visit(path)
  return hash.digest('hex')
}

export function unchanged(record: Installation): boolean {
  try {
    return record.identity === entryIdentity(record.path)
  } catch {
    return false
  }
}

export function updateInstallations(registry: Registry, name: string, records: Installation[]) {
  const all = registry.installations ?? []
  const previous = new Set<string>(all.filter(r => r.name === name).flatMap(r => r.environments))
  registry.installations = [...all.filter(r => r.name !== name), ...records]
  const skill = registry.skills[name]
  if (skill) {
    // Keep pre-receipt metadata for display only. It never authorizes removal.
    const prior = skill.installedEnvironments?.filter(env => !previous.has(env)) ?? []
    skill.installedEnvironments = [...new Set([...prior, ...records.flatMap(r => r.environments)])]
  }
}
