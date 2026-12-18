import { cac } from 'cac'
import * as p from '@clack/prompts'
import { dirname, join, resolve, sep } from 'node:path'
import { lstatSync, readlinkSync, rmSync, unlinkSync } from 'node:fs'
import { ensureGlobalDir } from '../lib/paths.js'
import { readRegistry, writeRegistry, type Installation, type Registry } from '../lib/registry.js'
import { ENVIRONMENTS, getGlobalEnvPath, parseEnvironments, targetHelp, type InstallTarget } from '../lib/environments.js'
import { currentUsesLegacy, legacySkillsDir, warnLegacySkills } from '../lib/antigravity.js'
import { scanInstalledSkills, type SkillLocation } from '../lib/installed-skills.js'
import { directoryKey, entryIdentity, installScope, realPath, unchanged, updateInstallations } from '../lib/installations.js'
import { success, info, warn, setVerboseMode } from '../lib/log.js'
import { getClaudeSettingsPath, removeSkillHooks } from '../lib/hooks.js'

interface UninstallOptions {
  global?: boolean
  local?: boolean
  env?: string
  includeShared?: boolean
  legacyAntigravity?: boolean
  yes?: boolean
  json?: boolean
  verbose?: boolean
}

interface Removal {
  path: string
  identity: string
  record?: Installation
  remove: InstallTarget[]
  keep: InstallTarget[]
  otherScope?: boolean
}

function isSource(path: string, registry: Registry, locations: SkillLocation[]) {
  const inside = (source?: string) => source === path || !!source?.startsWith(path + sep)
  for (const other of locations) {
    const entry = resolve(other.path)
    if (directoryKey(dirname(entry)) === dirname(path)) continue
    if (inside(other.realPath)) return true
    if (lstatSync(entry).isSymbolicLink() && inside(resolve(dirname(entry), readlinkSync(entry)))) return true
  }
  if (registry.installations?.some(r => inside(r.source))) return true
  return Object.values(registry.skills).some(skill => {
    const source = skill.originPath ?? skill.path
    return inside(resolve(source)) || inside(realPath(source))
  })
}

function planRemoval(
  name: string, locations: SkillLocation[], registry: Registry, options: UninstallOptions,
  filter?: InstallTarget[],
) {
  const scope = installScope(!!options.global, process.cwd())
  const actions: Removal[] = []
  const kept: { path: string; reason: string }[] = []
  for (const location of locations) {
    if (!!location.legacy !== !!options.legacyAntigravity) continue
    const path = join(directoryKey(dirname(resolve(location.path))), name)
    const preserve = (reason: string) => kept.push({ path, reason })
    if (location.legacy) {
      if (currentUsesLegacy(name) || isSource(path, registry, locations) ||
          locations.some(other => !other.legacy && directoryKey(dirname(other.path)) === dirname(path))) {
        preserve('The legacy entry is still in use.')
      } else {
        actions.push({ path, identity: entryIdentity(path), remove: ['antigravity'], keep: [] })
      }
      continue
    }

    const record = registry.installations?.find(r => r.name === name && r.path === path && r.scope === scope)
    if (!record) {
      preserve('No installation record for this scope.')
      continue
    }
    const remove = record.environments.filter(env => !filter || filter.includes(env))
    if (!remove.length) continue
    const keep = record.environments.filter(env => !remove.includes(env))
    if (!remove.every(env => location.availableTo.includes(env)) || !unchanged(record)) {
      preserve('The installation or its directory has changed.')
      continue
    }
    const otherScope = registry.installations?.some(r => r !== record && r.path === path && r.identity === record.identity)
    if (!keep.length && !otherScope) {
      if (dirname(path) === directoryKey(legacySkillsDir) || isSource(path, registry, locations)) {
        preserve('The entry is a source or is used by another installation.')
        continue
      }
      const shared = location.availableTo.includes('shared') || dirname(path) === realPath(getGlobalEnvPath('shared')) ||
        location.availableTo.filter(env => Object.hasOwn(ENVIRONMENTS, env)).length > 1
      if (shared && !options.includeShared) {
        preserve('Shared directory. Use --include-shared to remove the final managed entry.')
        continue
      }
    }
    actions.push({ path, identity: record.identity, record, remove, keep, otherScope })
  }
  return { actions, kept }
}

function executeRemoval(name: string, plan: ReturnType<typeof planRemoval>, registry: Registry) {
  const removedPaths: string[] = []
  const removedFrom: InstallTarget[] = []
  let records = (registry.installations ?? []).filter(r => r.name === name)
  for (const { path, record, identity, remove, keep, otherScope } of plan.actions) {
    // Confirmation can take time. Revalidate immediately before removal.
    try {
      if (realPath(dirname(path)) !== dirname(path) || entryIdentity(path) !== identity) {
        throw new Error('The entry changed during confirmation.')
      }
      if (otherScope) {
        plan.kept.push({ path, reason: 'Still installed in another scope.' })
      } else if (keep.length) {
        plan.kept.push({ path, reason: `Still installed for ${keep.join(', ')}.` })
      } else {
        if (lstatSync(path).isSymbolicLink()) unlinkSync(path)
        else rmSync(path, { recursive: true })
        removedPaths.push(path)
      }
      removedFrom.push(...remove)
      if (record) {
        records = records.filter(r => r !== record)
        if (keep.length) records.push({ ...record, environments: keep })
      }
    } catch (err) {
      plan.kept.push({ path, reason: (err as Error).message })
    }
  }
  if (removedFrom.length && plan.actions.some(a => a.record)) {
    updateInstallations(registry, name, records)
    const skill = registry.skills[name]
    if (removedFrom.includes('claude-code') && !records.some(r => r.environments.includes('claude-code')) &&
        skill?.managedHooksPath === getClaudeSettingsPath()) {
      removeSkillHooks(name)
      delete skill.managedHooksPath
    }
    writeRegistry(registry)
  }
  return { name, removedFrom, removedPaths, kept: plan.kept }
}

export function registerUninstallCommand(cli: ReturnType<typeof cac>): void {
  cli
    .command('uninstall [skill]', 'Uninstall managed skills in the selected scope')
    .option('-g, --global', 'Uninstall from global directory')
    .option('-l, --local', 'Uninstall from project directory')
    .option('-e, --env <environments>', targetHelp)
    .option('--include-shared', 'Allow removal of the final managed entry in a shared directory')
    .option('--legacy-antigravity', 'Remove only the named legacy Antigravity install (requires --global)')
    .option('-y, --yes', 'Skip confirmation')
    .option('--json', 'Output as JSON')
    .option('--verbose', 'Show detailed logs')
    .action(async (skillName: string | undefined, options: UninstallOptions) => {
      ensureGlobalDir()
      if (options.verbose) setVerboseMode(true)

      function fail(error: string) {
        process.exitCode = 1
        if (options.json) console.log(JSON.stringify({ success: false, error }, null, 2))
        else warn(error)
      }

      if (options.global && options.local) return fail('Choose either --global or --local.')
      const legacy = !!options.legacyAntigravity
      if (legacy && (!options.global || !skillName || options.env || options.includeShared)) {
        return fail('Use uninstall <skill> --global --legacy-antigravity to remove only the old installation.')
      }
      const filter = options.env === undefined ? undefined : parseEnvironments(options.env)
      if (filter && !filter.length) return fail('No valid environments specified.')

      const installed = scanInstalledSkills(!!options.global)
      const registry = readRegistry()
      const candidates = new Map<string, ReturnType<typeof planRemoval>>()
      const old: string[] = []
      for (const [name, locations] of installed) {
        if (skillName && name !== skillName) continue
        if (locations.some(item => item.legacy)) old.push(name)
        const plan = planRemoval(name, locations, registry, options, filter)
        if (plan.actions.length || (skillName && plan.kept.length)) candidates.set(name, plan)
      }
      if (old.length && !legacy) {
        warnLegacySkills(old)
        console.warn('Legacy files kept. To remove only an old skill, use uninstall <skill> --global --legacy-antigravity.')
      }
      if (!candidates.size) return fail('No matching managed installation. No files removed.')
      if (skillName && !candidates.get(skillName)!.actions.length) {
        return fail(candidates.get(skillName)!.kept.map(k => `${k.path}: ${k.reason}`).join('\n'))
      }

      const selected = skillName ? [skillName] : await p.multiselect({
        message: 'Select skills to uninstall',
        options: Array.from(candidates, ([name, plan]) => ({
          value: name, label: name, hint: plan.actions.map(a => a.path).join(', '),
        })),
        required: false,
      })
      if (p.isCancel(selected) || !selected.length) return info('No skills selected.')

      if (!options.yes) {
        const paths = selected.flatMap(name => candidates.get(name)!.actions.map(a => a.path))
        const confirmed = await p.confirm({
          message: `Uninstall from ${paths.join(', ')}?`,
          initialValue: false,
        })
        if (p.isCancel(confirmed) || !confirmed) return fail('Operation cancelled.')
      }

      if (JSON.stringify(readRegistry()) !== JSON.stringify(registry)) {
        return fail('Installations changed during confirmation. No files removed. Run uninstall again.')
      }
      const removed = selected.map(name => executeRemoval(name, candidates.get(name)!, registry))
      const ok = removed.every(r => r.removedFrom.length > 0)
      if (!ok) process.exitCode = 1
      const message = ok ? `Uninstalled ${selected.join(', ')}` : 'Some entries could not be uninstalled.'
      if (options.json) {
        const details = skillName ? { skill: removed[0] } : { skills: removed }
        console.log(JSON.stringify({ success: ok, message, ...details }, null, 2))
      } else {
        for (const entry of removed.flatMap(r => r.kept)) warn(`Kept ${entry.path}: ${entry.reason}`)
        if (ok) success(message)
        else warn(message)
      }
    })
}
