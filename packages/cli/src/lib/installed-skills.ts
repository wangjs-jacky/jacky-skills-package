import { readdirSync, statSync } from 'node:fs'
import { homedir } from 'node:os'
import { join, relative } from 'node:path'
import { legacySkillsDir, legacySkillNames, manifestIncludesSkill, readSkillManifest } from './antigravity.js'
import { getAllowedEnvironments, getDiscoveryPaths, getEnvConfig, type InstallTarget } from './environments.js'
import { installScope, realPath } from './installations.js'
import { readRegistry } from './registry.js'

export interface SkillLocation {
  name: InstallTarget | 't3code:antigravity'
  label: string
  path: string
  realPath: string
  sameSourceAs?: string
  availableTo: string[]
  installedFor: InstallTarget[]
  legacy?: boolean
}

export function hasSkillFile(dir: string): boolean {
  return ['SKILL.md', 'skill.md'].some(file => {
    try {
      return statSync(join(dir, file)).isFile()
    } catch {
      return false
    }
  })
}

// Scan each physical directory once. Visibility is not proof of ownership.
// Separate child links remain individually addressable even for the same source.
export function scanInstalledSkills(global: boolean, projectDir = process.cwd()) {
  const skills = new Map<string, SkillLocation[]>()
  const scope = installScope(global, projectDir)
  const receipts = new Map(readRegistry().installations?.filter(r => r.scope === scope).map(r => [r.path, r]))
  const manifest = global ? readSkillManifest() : null
  const roots = new Map<string, { dir: string; targets: Set<SkillLocation['name']> }>()

  function addRoot(dir: string, target: SkillLocation['name']) {
    const key = realPath(dir)
    if (!key) return
    const root = roots.get(key) ?? { dir, targets: new Set<SkillLocation['name']>() }
    root.targets.add(target)
    roots.set(key, root)
  }
  for (const target of ['shared', ...getAllowedEnvironments()] as const) {
    for (const dir of getDiscoveryPaths(target, global, projectDir)) addRoot(dir, target)
  }
  // T3 Code's AGY provider has extra read paths. Never install to these as AGY.
  addRoot(global ? join(homedir(), '.gemini/antigravity-cli/skills') :
    join(projectDir, '.gemini/skills'), 't3code:antigravity')

  function add(name: string, dir: string, key: string, targets: Set<SkillLocation['name']>, legacy = false) {
    const path = join(dir, name)
    const source = realPath(path)
    if (!source || !hasSkillFile(path)) return
    const [target] = targets
    const available = new Set<string>(targets)
    if (!legacy) {
      if (targets.has('shared')) {
        available.add('orca')
        if (manifestIncludesSkill(path, manifest)) available.add('antigravity')
      }
      for (const provider of ['codex', 'claude-code', 'antigravity']) {
        if (available.has(provider)) available.add(`t3code:${provider}`)
      }
    }
    const locations = skills.get(name) ?? []
    locations.push({
      name: target,
      label: target === 't3code:antigravity' ? 'T3 Code (Antigravity)' : getEnvConfig(target).label,
      path: global ? path : relative(projectDir, path),
      realPath: source,
      availableTo: legacy ? [] : [...available],
      installedFor: legacy ? [] : receipts.get(join(key, name))?.environments ?? [],
      ...(legacy && { legacy: true }),
    })
    skills.set(name, locations)
  }

  for (const [key, { dir, targets }] of roots) {
    try {
      for (const item of readdirSync(dir, { withFileTypes: true })) {
        if (item.isDirectory() || item.isSymbolicLink()) add(item.name, dir, key, targets)
      }
    } catch {
      console.warn(`Cannot read ${dir}`)
    }
  }
  if (global) {
    for (const name of legacySkillNames()) add(name, legacySkillsDir, legacySkillsDir, new Set(['antigravity']), true)
  }
  return skills
}
