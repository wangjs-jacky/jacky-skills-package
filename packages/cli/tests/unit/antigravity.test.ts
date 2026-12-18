import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { command } from '../helpers/cli'
import {
  existsSync, lstatSync, mkdirSync, mkdtempSync, readFileSync, realpathSync,
  rmSync, symlinkSync, writeFileSync,
} from 'node:fs'
import { dirname, join } from 'node:path'
import { tmpdir } from 'node:os'

let home: string
let project: string
let config: string
let current: string
let old: string
let source: string

function skill(dir: string, content = 'original') {
  mkdirSync(dir, { recursive: true })
  writeFileSync(join(dir, 'SKILL.md'), content)
  return dir
}

function manifest(entries: unknown[], exclude?: string[]) {
  writeFileSync(join(config, 'skills.json'), JSON.stringify({ entries, exclude }))
}

function method(installMethod: string) {
  writeFileSync(join(home, '.j-skills/config.json'), JSON.stringify({ installMethod }))
}

beforeEach(() => {
  home = realpathSync(mkdtempSync(join(tmpdir(), 'j-skills-agy-')))
  project = join(home, 'project')
  config = join(home, '.gemini/config')
  current = join(config, 'skills/demo')
  old = join(home, '.gemini/antigravity/skills/demo')
  source = skill(join(home, 'repo/demo'))
  mkdirSync(config, { recursive: true })
  mkdirSync(project)
  mkdirSync(join(home, '.j-skills/linked'), { recursive: true })
  symlinkSync(source, join(home, '.j-skills/linked/demo'), 'junction')
  vi.stubEnv('CODEX_HOME', undefined)
  vi.stubEnv('CLAUDE_CONFIG_DIR', undefined)
  vi.stubEnv('HOME', home)
  vi.stubEnv('USERPROFILE', home)
  vi.spyOn(process, 'cwd').mockReturnValue(project)
  vi.resetModules() // Environment definitions capture homedir() at import time.
})

afterEach(() => {
  vi.restoreAllMocks()
  vi.unstubAllEnvs()
  rmSync(home, { recursive: true, force: true })
})

describe('Antigravity discovery', () => {
  it('separates AGY and Gemini CLI targets and hints', async () => {
    const { ENVIRONMENTS, getEnvOptions } = await import('../../src/lib/environments')
    expect(ENVIRONMENTS.antigravity.globalPath).toBe(join(config, 'skills'))
    expect(ENVIRONMENTS.antigravity.projectPaths).toEqual(['.agents/skills/', '.agent/skills/'])
    expect(ENVIRONMENTS['gemini-cli'].globalPath).toBe(join(home, '.gemini/skills'))
    const hints = getEnvOptions()
    expect(hints.find(e => e.value === 'antigravity')?.hint).toContain('~/.gemini/config/skills')
    expect(hints.find(e => e.value === 'gemini-cli')?.hint).toContain('~/.gemini/skills')
  })

  it('lists both scopes and reports the actual fallback path even after .agents appears', async () => {
    mkdirSync(join(project, '.agent/skills'), { recursive: true })
    const fallback = join('.agent/skills/demo')
    const install = await command('install', 'demo', '--env', 'antigravity')
    expect(install.json.installedTo[0].path).toBe(join(project, fallback))
    mkdirSync(join(project, '.agents/skills'), { recursive: true })
    skill(old)
    const result = await command('list', '--all')
    expect(result.json.project.demo.environments[0].path).toBe(fallback)
    expect(result.json.global.demo.environments[0]).toMatchObject({ path: old, legacy: true })
    expect(result.warnings).toContain(join(config, 'skills'))
    const removed = await command('uninstall', 'demo', '--local', '-y')
    expect(removed.json.skill.removedPaths).toEqual([join(project, fallback)])
    expect(existsSync(old)).toBe(true)
    await command('install', 'demo', '--env', 'antigravity')
    expect(lstatSync(join(project, '.agents/skills/demo')).isDirectory()).toBe(true)
  })

  it('warns on home scan without registering legacy copies or changing explicit project scans', async () => {
    skill(old)
    const scan = await command('scan-agents', '--force')
    expect(scan.warnings).toContain('Migrate')
    expect(scan.json.registered).toBe(0)
    expect((await command('scan-agents', project)).warnings).toBe('')
    expect(existsSync(join(old, 'SKILL.md'))).toBe(true)
  })

  it('keeps legacy-only skills on ordinary uninstall, including registered installs', async () => {
    skill(old)
    const { registerSkill, getSkill } = await import('../../src/lib/registry')
    registerSkill({ name: 'demo', source: 'linked', path: source, installedEnvironments: ['antigravity'] })
    const result = await command('uninstall', 'demo', '-g', '-y')
    expect(result.json.success).toBe(false)
    expect(result.warnings).toContain('--legacy-antigravity')
    expect(existsSync(old)).toBe(true)
    expect(getSkill('demo')?.path).toBe(source)
  })

  it('distinguishes both global locations and removes only the requested installation', async () => {
    skill(old, 'old')
    const install = await command('install', 'demo', '-g', '--env', 'antigravity')
    expect(install.warnings).toContain(dirname(old))
    expect(install.json.installedTo[0].path).toBe(current)
    const result = await command('list', '-g')
    expect(result.json.demo.environments.map((e: { path: string }) => e.path)).toEqual([current, old])
    expect(readFileSync(join(old, 'SKILL.md'), 'utf8')).toBe('old')
    const removed = await command('uninstall', 'demo', '-g', '-y')
    expect(removed.json.skill.removedPaths).toContain(current)
    expect(existsSync(current)).toBe(false)
    expect(existsSync(old)).toBe(true)
    expect(existsSync(source)).toBe(true)
  })

  it('requires a named global opt-in and keeps the current registry and link', async () => {
    mkdirSync(dirname(old), { recursive: true })
    symlinkSync(source, old, 'junction')
    await command('install', 'demo', '-g', '--env', 'antigravity')
    expect((await command('uninstall', 'demo', '--legacy-antigravity', '-y')).json.success).toBe(false)
    expect(existsSync(old)).toBe(true)
    const result = await command('uninstall', 'demo', '-g', '--legacy-antigravity', '-y')
    expect(result.json.skill.removedPaths).toEqual([old])
    expect(existsSync(old)).toBe(false)
    expect(existsSync(current)).toBe(true)
    expect(existsSync(source)).toBe(true)
    expect((await import('../../src/lib/registry')).getSkill('demo')).toBeDefined()
  })

  it('blocks removing a legacy source that the new install still links to', async () => {
    skill(old)
    mkdirSync(dirname(current))
    symlinkSync(old, current, 'junction')
    const result = await command('uninstall', 'demo', '-g', '--legacy-antigravity', '-y')
    expect(result.json.success).toBe(false)
    expect(realpathSync(current)).toBe(old)
  })

  it('ignores empty legacy folders and checks real path existence', async () => {
    const { checkEnvPathExists } = await import('../../src/lib/environments')
    expect(checkEnvPathExists('antigravity')).toBe(false)
    expect(checkEnvPathExists('antigravity', true)).toBe(false)
    mkdirSync(old, { recursive: true })
    expect(checkEnvPathExists('antigravity', true)).toBe(true)
    expect((await command('list', '-g')).warnings).toBe('')
  })

  it('does not offer legacy cleanup for an alias of the current directory', async () => {
    skill(current)
    mkdirSync(join(home, '.gemini/antigravity'))
    symlinkSync(join(config, 'skills'), join(home, '.gemini/antigravity/skills'), 'junction')
    const list = await command('list', '-g')
    expect(list.warnings).toBe('')
    expect(list.json.demo.environments).toHaveLength(1)
    expect((await command('uninstall', 'demo', '-g', '--legacy-antigravity', '-y')).json.success).toBe(false)
    expect(existsSync(current)).toBe(true)
  })
})

describe('Antigravity installation method', () => {
  it('handles a symlinked child in a manifest and a profile install', async () => {
    method('copy')
    manifest([{ path: '~/.j-skills/linked' }])
    const profiles = join(home, '.j-skills/profiles')
    mkdirSync(profiles)
    writeFileSync(join(profiles, 'test.json'), JSON.stringify({ name: 'test', skills: { include: ['demo'] } }))
    const result = await command('install', '--profile', 'test', '--env', 'antigravity', '-g')
    expect(result.json.success).toBe(true)
    expect(result.warnings).toContain('symlink')
    expect(lstatSync(current).isDirectory()).toBe(true)
  })

  it('tracks an add --env installation for uninstall without removing the source', async () => {
    method('symlink')
    const result = await command('add', source, '--env', 'antigravity', '-g')
    expect(result.json.success).toBe(true)
    expect(realpathSync(current)).toBe(source)
    expect((await command('uninstall', 'demo', '-g', '-y')).json.skill.removedPaths).toEqual([current])
    expect(existsSync(source)).toBe(true)
  })

  it('leaves conflicting links intact', async () => {
    mkdirSync(dirname(current))
    const other = skill(join(home, 'other/demo'))
    symlinkSync(other, current, 'junction')
    const { installToEnv } = await import('../../src/commands/install')
    expect(() => installToEnv(source, 'antigravity', true)).toThrow('different source')
    expect(realpathSync(current)).toBe(other)
  })

  it.each(['antigravity,gemini-cli', 'gemini-cli,antigravity'])(
    'keeps one project copy for shared targets in either order (%s)',
    async envs => {
      mkdirSync(join(project, '.agent/skills'), { recursive: true })
      method('copy')
      manifest([{ path: '~/repo' }])
      const result = await command('install', 'demo', '--env', envs)
      expect(result.json.installedTo).toHaveLength(2)
      const path = join(project, '.agents/skills/demo')
      expect(result.json.installedTo.map((item: { path: string }) => item.path)).toEqual([path, path])
      expect(lstatSync(path).isDirectory()).toBe(true)
      expect(result.warnings.match(/skills\.json/g)).toHaveLength(1)
    },
  )

  it('warns on a matching copy through the registry link and keeps JSON clean', async () => {
    method('copy')
    manifest([{ path: '~/repo', include_only: ['demo'] }])
    const result = await command('install', 'demo', '--env', 'antigravity', '-g')
    expect(result.warnings).toMatch(/skills.json.*realpath.*symlink/)
    expect(lstatSync(current).isSymbolicLink()).toBe(false)
    expect(readFileSync(join(current, 'SKILL.md'), 'utf8')).toBe('original')
    expect((await command('install', 'demo', '--env', 'gemini-cli', '-g')).warnings).toBe('')
  })

  it('links the original source without a copy warning and reflects edits', async () => {
    method('symlink')
    manifest([{ path: source }])
    const result = await command('install', 'demo', '--env', 'antigravity', '-g')
    expect(result.warnings).toBe('')
    expect(realpathSync(current)).toBe(source)
    skill(source, 'changed')
    expect(readFileSync(join(current, 'SKILL.md'), 'utf8')).toBe('changed')
  })

  it('matches single skills, relative paths, root aliases and explicitly nested skills', async () => {
    const { manifestIncludesSkill } = await import('../../src/lib/antigravity')
    symlinkSync(join(home, 'repo'), join(home, 'alias'), 'junction')
    for (const entry of [
      { path: source }, { path: join(source, 'SKILL.md') }, { path: '../../repo' },
      { path: '~/alias' }, { path: home, include_only: ['repo/demo'] },
    ]) {
      manifest([entry])
      expect(manifestIncludesSkill(source)).toBe(true)
    }
  })

  it('respects exclusions, allowlists, unrelated sources and one-level discovery', async () => {
    const { manifestIncludesSkill } = await import('../../src/lib/antigravity')
    skill(join(home, 'repo-other/demo'))
    for (const entry of [
      { path: '~/repo', exclude: ['demo'] }, { path: '~/repo', include_only: ['other'] },
      { path: '~/repo-other' }, { path: home }, { path: home, include_only: ['demo'] },
    ]) {
      manifest([entry])
      expect(manifestIncludesSkill(source)).toBe(false)
    }
    manifest([{ path: source }], ['demo'])
    expect(manifestIncludesSkill(source)).toBe(false)
  })

  it('ignores missing or malformed manifests and preserves a global-only source on reinstall', async () => {
    method('copy')
    const { manifestIncludesSkill } = await import('../../src/lib/antigravity')
    expect(manifestIncludesSkill(source)).toBe(false)
    writeFileSync(join(config, 'skills.json'), '{broken')
    rmSync(join(home, '.j-skills/linked/demo'))
    const cached = skill(join(home, '.j-skills/global/demo'))
    const result = await command('install', 'demo', '--env', 'antigravity', '-g')
    expect(result.warnings).toBe('')
    expect(existsSync(join(cached, 'SKILL.md'))).toBe(true)
    expect(existsSync(join(current, 'SKILL.md'))).toBe(true)
  })
})
