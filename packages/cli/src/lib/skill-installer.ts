import { cpSync, existsSync, lstatSync, mkdirSync, realpathSync, symlinkSync } from 'node:fs'
import { join, sep } from 'node:path'
import {
  getDiscoveryPaths, getFirstExistingProjectPath, type InstallTarget,
} from './environments.js'
import { legacySkillsDir, manifestIncludesSkill, manifestSelectsChild, warnLegacySkills } from './antigravity.js'
import { directoryKey, entryIdentity, installScope, realPath, unchanged, updateInstallations, validSkillName } from './installations.js'
import { hasSkillFile } from './installed-skills.js'
import { readRegistry, writeRegistry, type Installation, type RegistrySkill } from './registry.js'
import { readSkillMetadata } from './skill-metadata.js'

interface Destination {
  path: string
  environments: InstallTarget[]
  existing?: boolean
  record?: Installation
}

export interface Placement {
  path: string
  reused: boolean
  managed: boolean
}

function occupied(path: string): boolean {
  return !!lstatSync(path, { throwIfNoEntry: false })
}

// Plan all destinations before writing. A compatibility root is reused for an
// existing skill, never selected just because it contains other skills.
function destinations(name: string, targets: InstallTarget[], global: boolean, projectDir: string) {
  const shared = directoryKey(getDiscoveryPaths('shared', global, projectDir)[0])
  const legacy = directoryKey(legacySkillsDir)
  const providers = ['codex', 'gemini-cli'] as const
  const native = (env: typeof providers[number]) => {
    const paths = getDiscoveryPaths(env, global, projectDir)
    return directoryKey(paths[1])
  }
  const dedicated = providers.map(native).filter(dir => dir !== shared && occupied(join(dir, name)))
  const combine = targets.includes('shared') || (providers.every(env => targets.includes(env)) && !dedicated.length)
  const plans = new Map<string, Destination>()
  const dirs = new Map<InstallTarget, string>()

  for (const env of targets) {
    const candidates = getDiscoveryPaths(env, global, projectDir)
    const existing = candidates.find(dir => occupied(join(dir, name)))
    let dir = existing ?? candidates[0]
    if (!existing && (env === 'codex' || env === 'gemini-cli')) {
      dir = combine || (!global && !dedicated.length) ? shared : native(env)
    }
    if (env === 'antigravity' && !existing) {
      if (!global) dir = getFirstExistingProjectPath(env, projectDir)
      else if (occupied(join(shared, name)) && manifestIncludesSkill(join(shared, name))) dir = shared
    }
    dirs.set(env, directoryKey(dir))
  }
  if (global && targets.includes('antigravity') && existsSync(join(legacySkillsDir, name))) {
    warnLegacySkills([name])
  }
  if ([...dirs.values()].includes(shared)) {
    // Avoid creating a second entry that would shadow a native installation.
    if (!occupied(join(shared, name)) && dedicated.length) {
      throw new Error(`Shared install would duplicate ${join(dedicated[0], name)}. Existing files kept.`)
    }
    for (const provider of providers) {
      if (dirs.has(provider)) dirs.set(provider, shared)
    }
    const agy = dirs.get('antigravity')
    if (agy && !occupied(join(agy, name)) && (!global || manifestSelectsChild(shared, name))) {
      dirs.set('antigravity', shared)
    }
  }
  for (const [env, dir] of dirs) {
    if (dir === legacy) throw new Error(`Refusing to write to legacy Antigravity directory ${dir}.`)
    const path = join(dir, name)
    const plan = plans.get(dir) ?? { path, environments: [] as InstallTarget[] }
    plan.environments.push(env)
    plans.set(dir, plan)
  }
  return plans
}

export function installSkill(
  skill: Pick<RegistrySkill, 'name' | 'path' | 'source'>,
  targets: InstallTarget[],
  global: boolean,
  projectDir: string,
  method: unknown,
): Map<InstallTarget, Placement> {
  const { name } = skill
  if (!validSkillName(name) || !hasSkillFile(skill.path)) throw new Error(`Invalid skill: ${name}`)
  const source = realpathSync(skill.path)
  const scope = installScope(global, projectDir)
  const plans = destinations(name, targets, global, projectDir)
  const registry = readRegistry()
  const records = (registry.installations ?? []).filter(r => r.name === name)
  const installed = new Map<InstallTarget, Placement>()

  for (const plan of plans.values()) {
    const { path } = plan
    if (source.startsWith(path + sep) || path.startsWith(source + sep)) {
      throw new Error(`Source and installation directories overlap: ${path}`)
    }
    if (!occupied(path)) continue
    plan.existing = true
    const record = records.find(r => r.path === path && r.source === source && unchanged(r))
    if (record) {
      plan.record = records.find(r => r.scope === scope && r.path === path && r.identity === record.identity) ??
        { ...record, scope, environments: [] }
    } else if (realPath(path) !== source) {
      throw new Error(`${path} has a different source or local changes. Existing files kept.`)
    }
    // Reusing an unmanaged entry (including the source itself) never grants ownership.
  }

  let changed = false
  try {
    for (const [dir, plan] of plans) {
      const { path, environments } = plan
      if (!plan.existing) {
        const agy = environments.includes('antigravity')
        const link = method === 'symlink' || (method !== 'copy' && !(agy && !global) &&
          lstatSync(skill.path).isSymbolicLink())
        if (agy && !link && manifestIncludesSkill(source)) {
          console.warn(
            `Antigravity: skills.json already includes "${name}". A copy has a different realpath ` +
            'and may use extra customization tokens (20k budget). Use j-skills config:set installMethod symlink.'
          )
        }

        mkdirSync(dir, { recursive: true })
        if (realpathSync(dir) !== dir) throw new Error(`Directory changed during install: ${dir}`)
        if (link) symlinkSync(source, path, 'junction')
        else {
          // Reserve an empty leaf exclusively. Never merge into or replace an existing directory.
          mkdirSync(path)
          cpSync(source, path, { recursive: true, force: false, errorOnExist: true, verbatimSymlinks: true })
        }
        plan.record = { name, path, scope, source, identity: entryIdentity(path), environments: [] }
      }
      if (plan.record) {
        const previous = records.findIndex(r => r.path === path && r.scope === scope)
        if (previous >= 0) records.splice(previous, 1)
        records.push(plan.record)
        const all = new Set([...plan.record.environments, ...environments])
        if (all.size !== plan.record.environments.length) {
          plan.record.environments = [...all]
          changed = true
        }
      }
      for (const env of environments) {
        installed.set(env, { path, reused: !!plan.existing, managed: !!plan.record })
      }
    }
  } finally {
    // Keep receipts for completed entries even if a later IO operation fails.
    if (changed) {
      registry.skills[name] ??= {
        ...skill, category: readSkillMetadata(skill.path).category, installedAt: new Date().toISOString(),
      }
      updateInstallations(registry, name, records)
      writeRegistry(registry)
    }
  }
  return installed
}
