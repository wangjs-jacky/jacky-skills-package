import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  existsSync, lstatSync, mkdirSync, mkdtempSync, readFileSync, readlinkSync, realpathSync,
  rmSync, symlinkSync, unlinkSync, writeFileSync,
} from 'node:fs'
import { dirname, join } from 'node:path'
import { tmpdir } from 'node:os'
import { command } from '../helpers/cli'

let home: string
let project: string
let source: string
let shared: string
let claude: string
let codex: string
let gemini: string
let root: string

function skill(path: string, body = 'original') {
  mkdirSync(path, { recursive: true })
  writeFileSync(join(path, 'SKILL.md'), body)
  return path
}

function link(from: string, to: string) {
  mkdirSync(dirname(to), { recursive: true })
  symlinkSync(from, to, 'junction')
}

function config(method: string) {
  writeFileSync(join(root, 'config.json'), JSON.stringify({ installMethod: method }))
}

function install(env: string) {
  return command('install', 'demo', '-g', '--env', env)
}

function uninstall(...args: string[]) {
  return command('uninstall', 'demo', '-g', '-y', ...args)
}

beforeEach(() => {
  home = realpathSync(mkdtempSync(join(tmpdir(), 'j-skills-shared-')))
  project = join(home, 'project')
  root = join(home, '.j-skills')
  shared = join(home, '.agents/skills/demo')
  claude = join(home, '.claude/skills/demo')
  codex = join(home, '.codex/skills/demo')
  gemini = join(home, '.gemini/skills/demo')
  source = skill(join(home, 'repo/demo'))
  mkdirSync(project)
  link(source, join(root, 'linked/demo'))
  vi.stubEnv('HOME', home)
  vi.stubEnv('USERPROFILE', home)
  vi.stubEnv('CLAUDE_CONFIG_DIR', undefined)
  vi.stubEnv('CODEX_HOME', undefined)
  vi.spyOn(process, 'cwd').mockReturnValue(project)
  vi.resetModules()
})

afterEach(() => {
  vi.restoreAllMocks()
  vi.unstubAllEnvs()
  rmSync(home, { recursive: true, force: true })
})

describe('shared discovery', () => {
  it('lists one physical root with host visibility, without claiming ownership', async () => {
    link(source, shared)
    link(dirname(shared), dirname(claude))
    link(dirname(shared), dirname(codex))
    link(join(home, 'missing'), join(dirname(shared), 'broken'))
    mkdirSync(join(dirname(shared), 'empty'))
    const { json } = await command('list', '--global')
    expect(Object.keys(json)).toEqual(['demo'])
    expect(json.demo.environments).toHaveLength(1)
    expect(json.demo.environments[0]).toMatchObject({
      path: shared, realPath: source, installedFor: [],
      availableTo: expect.arrayContaining(['orca', 'codex', 'gemini-cli', 'claude-code',
        't3code:codex', 't3code:claude-code']),
    })
    expect(json.demo.environments[0].availableTo).not.toContain('antigravity')
    expect((await import('../../src/lib/environments')).checkEnvPathExists('gemini-cli', true)).toBe(true)
    expect(existsSync(dirname(gemini))).toBe(false)
  })

  it('keeps distinct same-name sources and finds provider-only project roots', async () => {
    skill(shared)
    skill(codex, 'native')
    skill(join(project, '.codex/skills/project-codex'))
    skill(join(project, '.gemini/skills/project-gemini'))
    skill(join(home, '.gemini/antigravity-cli/skills/t3'))
    const { json } = await command('list', '--all')
    expect(json.global.demo.environments.map((e: { realPath: string }) => e.realPath)).toEqual([shared, codex])
    expect(json.project['project-codex'].environments[0].availableTo).toContain('t3code:codex')
    expect(json.project['project-gemini'].environments[0].availableTo).toContain('gemini-cli')
    expect(json.global.t3.environments[0].name).toBe('t3code:antigravity')
    expect(json.global.demo.environments[0].availableTo).not.toContain('claude-code')
  })

  it('recognizes an AGY manifest pointing to the shared root, with include_only', async () => {
    link(source, shared)
    skill(join(dirname(shared), 'other'))
    const dir = join(home, '.gemini/config')
    mkdirSync(dir, { recursive: true })
    const manifest = JSON.stringify({ entries: [{ path: '~/.agents/skills', include_only: ['demo'] }] })
    writeFileSync(join(dir, 'skills.json'), manifest)
    const { json } = await command('list', '--global')
    expect(json.demo.environments[0].availableTo).toContain('t3code:antigravity')
    expect(json.other.environments[0].availableTo).not.toContain('t3code:antigravity')
    expect((await install('t3code:antigravity')).json.installedTo[0]).toMatchObject({
      path: shared, reused: true, managed: false,
    })
    expect(existsSync(join(dir, 'skills/demo'))).toBe(false)
    expect(readFileSync(join(dir, 'skills.json'), 'utf8')).toBe(manifest)
  })

  it('deduplicates scan aliases and never promotes a managed copy into a source, even with --force', async () => {
    link(source, join(dirname(shared), 'alias-a'))
    link(source, join(dirname(shared), 'alias-b'))
    expect((await command('scan-agents')).json.registered).toBe(1)
    config('copy')
    await install('orca')
    const { json } = await command('scan-agents', '--force')
    expect(json.skills.find((s: { name: string }) => s.name === 'demo').action).toBe('skipped-linked')
    expect((await import('../../src/lib/registry')).getSkill('demo')?.source).toBe('linked')
  })
})

describe('provider-aware installation', () => {
  it.each(['t3code,orca,gemini-cli,codex,t3-code:codex', 'gemini-cli,codex,orca'])(
    'creates one shared entry for aliases and multiple providers in any order (%s)', async envs => {
      const { json } = await install(envs)
      expect(json.installedTo).toHaveLength(3)
      expect(new Set(json.installedTo.map((i: { path: string }) => i.path))).toEqual(new Set([shared]))
      expect(realpathSync(shared)).toBe(source)
      expect([codex, gemini, join(home, '.t3'), join(home, '.orca')].some(path => existsSync(path))).toBe(false)
      const original = lstatSync(shared).ino
      const again = await install('codex,gemini-cli')
      expect(again.json.installedTo.every((p: { reused: boolean }) => p.reused)).toBe(true)
      expect(lstatSync(shared).ino).toBe(original)
    })

  it('routes T3 Code and Orca by provider, respecting custom global configuration roots', async () => {
    vi.stubEnv('CLAUDE_CONFIG_DIR', join(home, 'custom-claude'))
    vi.stubEnv('CODEX_HOME', join(home, 'custom-codex'))
    const result = await install('t3code:claude-code,orca:claude-code,t3code:codex,orca:antigravity')
    expect(result.json.installedTo.map((i: { path: string }) => i.path)).toEqual([
      join(home, 'custom-claude/skills/demo'), join(home, 'custom-codex/skills/demo'),
      join(home, '.gemini/config/skills/demo'),
    ])
    expect(existsSync(claude)).toBe(false)
    expect(existsSync(codex)).toBe(false)
    expect((await command('list', '-g')).json.demo.environments).toHaveLength(3)
    expect((await uninstall()).json.skill.removedPaths).toHaveLength(3)
  })

  it('uses the dedicated Gemini CLI path alone and avoids later shadowing', async () => {
    expect((await install('gemini-cli')).json.installedTo[0].path).toBe(gemini)
    expect((await install('codex,gemini-cli')).json.installedTo[0].path).toBe(codex)
    expect((await install('orca')).json.success).toBe(false)
    expect(existsSync(shared)).toBe(false)
    expect(realpathSync(gemini)).toBe(source)
  })

  it('collapses a symlinked Claude root with Codex without requiring explicit shared selection', async () => {
    mkdirSync(dirname(shared), { recursive: true })
    link(dirname(shared), dirname(claude))
    const result = await install('codex,claude-code')
    expect(result.json.installedTo.map((item: { path: string }) => item.path)).toEqual([shared, shared])
    expect(existsSync(codex)).toBe(false)
  })

  it('uses an existing project-specific fallback without creating a new shared entry', async () => {
    const path = join(project, '.gemini/skills/demo')
    link(source, path)
    const result = await command('install', 'demo', '--env', 'gemini-cli')
    expect(result.json.installedTo[0]).toMatchObject({ path, managed: false, reused: true })
    expect(existsSync(join(project, '.agents'))).toBe(false)
  })

  it('does not overwrite a foreign or broken link, even if another target was writable', async () => {
    const other = skill(join(home, 'other/demo'))
    link(other, shared)
    const conflict = await install('claude-code,codex')
    expect(conflict.json.success).toBe(false)
    expect(realpathSync(shared)).toBe(other)
    expect(existsSync(claude)).toBe(false)
    unlinkSync(shared)
    link(join(home, 'missing'), shared)
    expect((await install('gemini-cli')).json.success).toBe(false)
    expect(lstatSync(shared).isSymbolicLink()).toBe(true)
    expect(existsSync(gemini)).toBe(false)
  })

  it('reuses a scanned source even when it is the install destination', async () => {
    unlinkSync(join(root, 'linked/demo'))
    skill(shared)
    await command('scan-agents')
    expect((await install('codex,gemini-cli')).json.installedTo[0]).toMatchObject({ managed: false, reused: true })
    expect((await uninstall('--include-shared')).json.success).toBe(false)
    expect(existsSync(join(shared, 'SKILL.md'))).toBe(true)
  })

  it('expands all native targets for single and profile installs, retaining -y defaults', async () => {
    const { getAllowedEnvironments } = await import('../../src/lib/environments')
    const all = getAllowedEnvironments()
    expect(all.length).toBeGreaterThan(4)
    const defaults = await command('install', 'demo', '-y')
    expect(defaults.json.installedTo).toHaveLength(4)
    const single = await command('install', 'demo', '--all-env', '-g', '-y')
    expect(single.json.installedTo.map((p: { name: string }) => p.name)).toEqual(all)
    expect(existsSync(shared)).toBe(true)
    expect(existsSync(codex) || existsSync(gemini)).toBe(false)
    writeFileSync(join(root, 'profiles/all.json'), JSON.stringify({ name: 'all', skills: { include: ['demo'] } }))
    const profile = await command('install', '--profile', 'all', '--all-env', '-y')
    expect(profile.json.installed[0].environments).toEqual(all)
    const { readRegistry } = await import('../../src/lib/registry')
    const records = readRegistry().installations!
    const paths = new Set(records.map(r => r.path))
    expect(records.length).toBe(paths.size)
    expect(paths.size).toBeLessThan(2 * all.length)
    expect(existsSync(join(home, '.gemini/antigravity'))).toBe(false)
  })
})

describe('safe uninstall', () => {
  it('protects an indirect shared entry on ordinary uninstall, even with -y', async () => {
    mkdirSync(dirname(shared), { recursive: true })
    link(dirname(shared), dirname(claude))
    await install('claude-code')
    const result = await uninstall()
    expect(result.json.success).toBe(false)
    expect(result.json.error).toContain('--include-shared')
    expect(realpathSync(claude)).toBe(source)
    expect((await uninstall('--include-shared')).json.skill.removedPaths).toEqual([shared])
    expect(existsSync(claude)).toBe(false)
    expect(lstatSync(dirname(claude)).isSymbolicLink()).toBe(true)
    expect(existsSync(source)).toBe(true)
  })

  it('retains other environment references and only removes the final shared link explicitly', async () => {
    await install('codex,gemini-cli')
    const first = await uninstall('--env', 't3code:codex')
    expect(first.json.skill.removedFrom).toEqual(['codex'])
    expect(first.json.skill.removedPaths).toEqual([])
    expect(realpathSync(shared)).toBe(source)
    expect((await command('list', '-g')).json.demo.environments[0].installedFor).toEqual(['gemini-cli'])
    expect((await uninstall('--env', 'gemini-cli')).json.success).toBe(false)
    expect((await uninstall('--env', 'gemini-cli', '--include-shared')).json.skill.removedPaths).toEqual([shared])
    expect(existsSync(shared)).toBe(false)
    expect(realpathSync(join(root, 'linked/demo'))).toBe(source)
    expect((await import('../../src/lib/registry')).getSkill('demo')?.installedEnvironments).toEqual([])
  })

  it('preserves a user-owned link on reuse, including through a Claude directory alias', async () => {
    link(source, shared)
    link(dirname(shared), dirname(claude))
    const result = await install('claude-code,orca')
    expect(result.json.installedTo.every((p: { managed: boolean }) => !p.managed)).toBe(true)
    expect((await uninstall('--include-shared')).json.success).toBe(false)
    expect(realpathSync(shared)).toBe(source)
  })

  it('leaves unregistered and pre-receipt entries alone, and never deletes an old global cache', async () => {
    const { registerSkill, getSkill } = await import('../../src/lib/registry')
    skill(claude)
    skill(gemini, 'private')
    const cached = skill(join(root, 'global/demo'), 'cache')
    expect((await uninstall()).json.success).toBe(false)
    registerSkill({ name: 'demo', path: source, source: 'linked', installedEnvironments: ['claude-code'] })
    expect((await uninstall()).json.success).toBe(false)
    expect((await install('claude-code')).json.success).toBe(false)
    await install('antigravity')
    const result = await uninstall()
    expect(result.json.skill.removedFrom).toEqual(['antigravity'])
    expect(getSkill('demo')?.installedEnvironments).toEqual(['claude-code'])
    expect(existsSync(claude)).toBe(true)
    expect(readFileSync(join(gemini, 'SKILL.md'), 'utf8')).toBe('private')
    expect(readFileSync(join(cached, 'SKILL.md'), 'utf8')).toBe('cache')
  })

  it('refuses to remove a changed or re-created symlink, including one to the same source', async () => {
    await install('codex')
    unlinkSync(codex)
    link(skill(join(home, 'elsewhere/demo')), codex)
    expect((await uninstall()).json.success).toBe(false)
    expect(existsSync(codex)).toBe(true)
    unlinkSync(codex)
    link(source, codex)
    expect((await uninstall()).json.success).toBe(false)
    expect(realpathSync(codex)).toBe(source)
  })

  it('copies nested and hidden files and retains relative links in the new directory', async () => {
    config('copy')
    mkdirSync(join(source, 'assets'))
    writeFileSync(join(source, 'assets', 'demo.txt'), 'copied asset')
    writeFileSync(join(source, '.settings'), 'hidden')
    symlinkSync(join('assets', 'demo.txt'), join(source, 'readme'), 'file')
    const result = await install('claude-code')
    expect(result.json.success, result.json.error).toBe(true)
    expect(readFileSync(join(claude, 'SKILL.md'), 'utf8')).toBe('original')
    expect(readFileSync(join(claude, '.settings'), 'utf8')).toBe('hidden')
    expect(readlinkSync(join(claude, 'readme'))).toBe(join('assets', 'demo.txt'))
    expect(readFileSync(join(claude, 'readme'), 'utf8')).toBe('copied asset')
    expect((await uninstall()).json.skill.removedPaths).toEqual([claude])
    expect(existsSync(join(source, 'assets', 'demo.txt'))).toBe(true)
  })

  it('never merges a copy into a destination created after the initial check', async () => {
    const { copySkillDirectory } = await import('../../src/lib/installations')
    skill(claude, 'untouched')
    writeFileSync(join(source, 'extra'), 'new file')
    expect(() => copySkillDirectory(source, claude)).toThrow(/EEXIST/)
    expect(readFileSync(join(claude, 'SKILL.md'), 'utf8')).toBe('untouched')
    expect(existsSync(join(claude, 'extra'))).toBe(false)
  })

  it('preserves an edited copy and its nested user files on reinstall and uninstall', async () => {
    config('copy')
    await install('claude-code')
    expect(lstatSync(claude).isDirectory()).toBe(true)
    expect((await install('claude-code')).json.installedTo[0].reused).toBe(true)
    const notes = join(claude, 'local.txt')
    writeFileSync(notes, 'user notes')
    expect((await uninstall()).json.success).toBe(false)
    expect((await install('claude-code')).json.success).toBe(false)
    expect(readFileSync(notes, 'utf8')).toBe('user notes')
  })

  it('never follows a re-pointed parent directory to another skill', async () => {
    const first = join(home, 'first')
    const second = join(home, 'second')
    mkdirSync(first)
    skill(join(second, 'demo'))
    link(first, dirname(claude))
    await install('claude-code')
    unlinkSync(dirname(claude))
    link(second, dirname(claude))
    expect((await uninstall()).json.success).toBe(false)
    expect(existsSync(join(first, 'demo'))).toBe(true)
    expect(existsSync(join(second, 'demo'))).toBe(true)
  })

  it('isolates global and distinct project receipts and leaves the source registered', async () => {
    const other = join(home, 'other')
    mkdirSync(other)
    await command('add', source, '--target', other, '--env', 'claude-code')
    await command('install', 'demo', '--env', 'claude-code')
    await install('claude-code')
    const { getSkill, readRegistry } = await import('../../src/lib/registry')
    expect(readRegistry().installations).toHaveLength(3)
    expect((await command('uninstall', 'demo', '-l', '-y')).json.skill.removedPaths)
      .toEqual([join(project, '.claude/skills/demo')])
    expect(readRegistry().installations).toHaveLength(2)
    expect(existsSync(claude)).toBe(true)
    expect((await uninstall()).json.skill.removedPaths).toEqual([claude])
    expect(existsSync(join(other, '.claude/skills/demo'))).toBe(true)
    expect(getSkill('demo')?.source).toBe('marketplace')
    expect(readRegistry().installations).toHaveLength(1)
  })

  it('keeps hooks until the last managed Claude install is gone, preserving prefix matches', async () => {
    const hook = { type: 'command', command: 'echo hello' }
    const settings = join(home, '.claude/settings.json')
    mkdirSync(dirname(settings))
    writeFileSync(settings, JSON.stringify({
      hooks: { Stop: [{ matcher: '', hooks: [{ ...hook, command: 'echo there # skill: demo-other' }] }] },
    }))
    mkdirSync(join(source, 'hooks'))
    writeFileSync(join(source, 'hooks/hooks.json'), JSON.stringify({ hooks: { Stop: [{ matcher: '', hooks: [hook] }] } }))
    await command('install', 'demo', '--env', 'claude-code')
    await install('claude-code')
    await uninstall()
    expect(readFileSync(settings, 'utf8')).toContain('echo hello')
    await command('uninstall', 'demo', '-l', '-y')
    expect(readFileSync(settings, 'utf8')).not.toContain('echo hello')
    expect(readFileSync(settings, 'utf8')).toContain('demo-other')
  })
})

describe('shared installation across scopes and manifest roots', () => {
  it('retains a single managed copy referenced by both a project and a global install', async () => {
    config('copy')
    await install('orca')
    link(dirname(shared), join(project, '.agents/skills'))
    expect((await command('install', 'demo', '--env', 'codex')).json.installedTo[0])
      .toMatchObject({ reused: true, managed: true, path: shared })
    const global = await uninstall('--include-shared')
    expect(global.json.skill.removedPaths).toEqual([])
    expect(existsSync(shared)).toBe(true)
    const local = await command('uninstall', 'demo', '-y', '--include-shared')
    expect(local.json.skill.removedPaths).toEqual([shared])
    expect(existsSync(source)).toBe(true)
  })

  it.each([true, false])('respects a manifest when planning a new shared root (allowed=%s)', async allowed => {
    config('copy')
    const dir = join(home, '.gemini/config')
    mkdirSync(dir, { recursive: true })
    writeFileSync(join(dir, 'skills.json'), JSON.stringify({
      entries: [{ path: '~/.agents/skills', include_only: [allowed ? 'demo' : 'other'] }],
    }))
    const result = await install('antigravity,codex,gemini-cli')
    expect(result.json.installedTo[0].path).toBe(allowed ? shared : join(dir, 'skills/demo'))
    expect(existsSync(join(dir, 'skills/demo'))).toBe(!allowed)
    expect(existsSync(shared)).toBe(true)
  })

  it('keeps a legacy symlink used by the current AGY link', async () => {
    const old = join(home, '.gemini/antigravity/skills/demo')
    const current = join(home, '.gemini/config/skills/demo')
    link(source, old)
    link(old, current)
    expect((await uninstall('--legacy-antigravity')).json.success).toBe(false)
    expect(realpathSync(current)).toBe(source)
  })
})

describe('discovery filters and external dependencies', () => {
  it('filters by readable roots, including T3-specific reads, without leaking other providers', async () => {
    skill(shared)
    skill(join(home, '.claude/skills/other'))
    skill(join(home, '.gemini/antigravity-cli/skills/agy-only'))
    const list = async (target: string) => Object.keys((await command('list', '-g', '--env', target)).json)
    expect(await list('t3code')).toEqual(['demo'])
    expect(await list('gemini-cli')).toEqual(['demo'])
    expect(await list('orca')).toEqual(['demo'])
    expect(await list('t3code:claude-code')).toEqual(['other'])
    expect(await list('t3code:antigravity')).toEqual(['agy-only'])
    expect(await list('antigravity')).toEqual([])
  })

  it('preserves a managed directory if another provider link uses it as a source', async () => {
    config('copy')
    await install('codex')
    link(codex, claude)
    expect((await uninstall('--env', 'codex', '--include-shared')).json.success).toBe(false)
    expect(realpathSync(claude)).toBe(codex)
  })

  it('never clears unrelated preexisting hooks when installing a skill with no hooks', async () => {
    const file = join(home, '.claude/settings.json')
    mkdirSync(dirname(file))
    const settings = JSON.stringify({
      hooks: { Stop: [{ hooks: [{ type: 'command', command: 'echo user # skill: demo' }] }] },
    })
    writeFileSync(file, settings)
    await install('claude-code')
    await uninstall()
    expect(readFileSync(file, 'utf8')).toBe(settings)
  })

  it('does not let an Orca alias or -y bypass shared deletion safeguards', async () => {
    await install('orca')
    expect((await uninstall('--env', 'orca')).json.success).toBe(false)
    expect(realpathSync(shared)).toBe(source)
    expect((await uninstall('--env', 'orca', '--include-shared')).json.skill.removedPaths).toEqual([shared])
  })
})

describe('existing links', () => {
  it('marks multiple links to one source separately from conflicting copies of the same name', async () => {
    link(source, shared)
    link(source, codex)
    skill(gemini, 'another source')
    const result = await command('list', '-g')
    const rows = result.json.demo.environments
    expect(rows).toHaveLength(3)
    expect(rows.find((item: { path: string }) => item.path === codex).sameSourceAs).toBe(shared)
    expect(rows.find((item: { path: string }) => item.path === gemini).sameSourceAs).toBeUndefined()
    expect((await uninstall('--include-shared')).json.success).toBe(false)
    expect([shared, codex, gemini].every(path => existsSync(path))).toBe(true)
  })

  it('does not import legacy AGY files through a shared root alias', async () => {
    const old = skill(join(home, '.gemini/antigravity/skills/demo'))
    link(dirname(old), dirname(shared))
    expect((await command('scan-agents', '--force')).json.registered).toBe(0)
    expect((await install('orca')).json.success).toBe(false)
    expect((await uninstall('--legacy-antigravity')).json.success).toBe(false)
    expect(existsSync(old)).toBe(true)
  })
})
