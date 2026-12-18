import { existsSync, lstatSync, readFileSync, readdirSync, readlinkSync } from 'node:fs'
import { homedir } from 'node:os'
import { basename, dirname, join, resolve, sep } from 'node:path'
import { directoryKey, realPath } from './installations.js'
import { ENVIRONMENTS, getGlobalEnvPath } from './environments.js'

export const legacySkillsDir = ENVIRONMENTS.antigravity.legacyGlobalPath!
const configDir = dirname(getGlobalEnvPath('antigravity'))

export function legacySkillNames(): string[] {
  if (sharedSkillsDir()) return []
  try {
    return readdirSync(legacySkillsDir, { withFileTypes: true })
      .filter(entry => entry.isDirectory() || entry.isSymbolicLink())
      .map(entry => entry.name)
      .filter(name => existsSync(join(legacySkillsDir, name, 'SKILL.md')) ||
        existsSync(join(legacySkillsDir, name, 'skill.md')))
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code !== 'ENOENT') console.warn(`Cannot read ${legacySkillsDir}`)
    return []
  }
}

export function warnLegacySkills(names: string[]): void {
  if (!names.length) return
  console.warn(
    `Antigravity: legacy skills in ${legacySkillsDir} (${names.join(', ')}). ` +
    `Migrate to ${getGlobalEnvPath('antigravity')} and verify before removing the originals.`
  )
}

// Some users have already linked one discovery directory to the other.
export function sharedSkillsDir(): boolean {
  const legacy = realPath(legacySkillsDir)
  return !!legacy && legacy === realPath(getGlobalEnvPath('antigravity'))
}

// A migration that linked to the old directory still depends on its contents.
export function currentUsesLegacy(name: string): boolean {
  const old = join(legacySkillsDir, name)
  const path = join(getGlobalEnvPath('antigravity'), name)
  const current = realPath(path)
  if (!current) return false
  if (lstatSync(path).isSymbolicLink()) {
    const target = resolve(dirname(path), readlinkSync(path))
    if (target === old || target.startsWith(old + sep)) return true
  }
  const legacy = realPath(old)
  if (!legacy || lstatSync(old).isSymbolicLink()) return false
  return current === legacy || current.startsWith(legacy + sep)
}

function matches(patterns: unknown, item: string): boolean {
  return Array.isArray(patterns) && patterns.some(p => p === item || p === basename(item))
}

// Best-effort check of direct entries only. Never edit the manifest or follow inherits.
// https://antigravity.google/docs/customization-discovery/
export function readSkillManifest() {
  try {
    return JSON.parse(readFileSync(join(configDir, 'skills.json'), 'utf8'))
  } catch {
    return null
  }
}

function manifestPath(path: string) {
  return resolve(configDir, path.replace(/^~(?=[/\\]|$)/, () => homedir()))
}

// When a batch will create the shared root, it does not have a realpath yet.
export function manifestSelectsChild(dir: string, name: string, manifest = readSkillManifest()): boolean {
  if (!Array.isArray(manifest?.entries) || matches(manifest.exclude, name)) return false
  for (const entry of manifest.entries) {
    if (typeof entry?.path !== 'string' || !entry.path || matches(entry.exclude, name)) continue
    if (entry.include_only != null && (!Array.isArray(entry.include_only) || !entry.include_only.includes(name))) continue
    if (directoryKey(manifestPath(entry.path)) === dir && !existsSync(join(dir, 'SKILL.md'))) return true
  }
  return false
}

export function manifestIncludesSkill(source: string, manifest = readSkillManifest()): boolean {
  if (!Array.isArray(manifest?.entries)) return false
  const skill = realPath(source)
  if (!skill) return false

  for (const entry of manifest.entries) {
    if (typeof entry?.path !== 'string' || !entry.path) continue
    const root = realPath(manifestPath(entry.path))
    if (!root) continue

    const direct = root === skill || (basename(root).toLowerCase() === 'skill.md' && dirname(root) === skill)
    if (!direct && existsSync(join(root, 'SKILL.md'))) continue

    // Resolve candidate children too: the entry may contain symlinks into a repo.
    // Only include_only can select a nested skill. Do not scan whole repositories.
    const name = basename(skill)
    const candidates = entry.include_only ?? [...new Set([name, basename(source)])]
    if (!Array.isArray(candidates)) continue
    for (const item of candidates) {
      if (typeof item !== 'string' || !item || item.startsWith('/') || item.split('/').includes('..')) continue
      if (matches(manifest.exclude, item) || matches(entry.exclude, item)) continue
      if (direct ? item === name : realPath(join(root, item)) === skill) return true
    }
  }
  return false
}
