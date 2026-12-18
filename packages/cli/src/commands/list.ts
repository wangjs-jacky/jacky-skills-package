/**
 * list 命令 - 查看已安装的 skills
 */
import { cac } from 'cac'
import * as p from '@clack/prompts'
import { ensureGlobalDir } from '../lib/paths.js'
import { discoveryFilter, targetHelp } from '../lib/environments.js'
import { info } from '../lib/log.js'
import { warnLegacySkills } from '../lib/antigravity.js'
import { scanInstalledSkills, type SkillLocation } from '../lib/installed-skills.js'

function listSkills(global: boolean, search?: string, filter?: string[]) {
  const keyword = search?.toLowerCase() ?? ''
  const skills = Array.from(scanInstalledSkills(global))
    .filter(([name]) => name.toLowerCase().includes(keyword))
    .map(([name, locations]) => [name, locations.filter(location =>
      !filter || filter.some(env => location.availableTo.includes(env) || location.name === env)
    )] as const)
    .filter(([, locations]) => locations.length > 0)
  if (global) {
    warnLegacySkills(skills.filter(([, envs]) => envs.some(e => e.legacy)).map(([name]) => name))
  }
  return Object.fromEntries(skills.map(([name, environments]) => {
    const sources = new Map<string, string>()
    for (const entry of environments) {
      const first = sources.get(entry.realPath)
      if (first) entry.sameSourceAs = first
      else sources.set(entry.realPath, entry.path)
    }
    return [name, { name, environments }]
  }))
}

function printSkills(skills: Record<string, { name: string; environments: SkillLocation[] }>, global: boolean) {
  const entries = Object.values(skills)
  if (!entries.length) {
    info(global ? 'No global skills found.' : 'No skills found in current project.')
    return
  }

  p.intro(`${global ? 'Global' : 'Project'} Skills (${entries.length})`)
  for (const { name, environments } of entries) {
    console.log(`\n  \x1b[36m${name}\x1b[0m`)
    for (const env of environments) {
      console.log(`    📁 ${env.path}${env.legacy ? ' (legacy)' : ''}`)
      if (env.sameSourceAs) console.log(`       Same source as ${env.sameSourceAs}`)
      if (!env.legacy) {
        console.log(`       Discovery: ${env.availableTo.join(', ')}`)
        console.log(`       Installed for: ${env.installedFor.join(', ') || 'untracked'}`)
      }
    }
  }
  console.log('')
}

export function registerListCommand(cli: ReturnType<typeof cac>): void {
  cli
    .command('list [skill]', 'List installed skills')
    .option('-g, --global', 'List global skills only')
    .option('-l, --local', 'List skills in current project directory')
    .option('-a, --all', 'List all skills (project + global)')
    .option('-e, --env <environments>', targetHelp)
    .option('--json', 'Output as JSON')
    .option('-s, --search <keyword>', 'Search skills by name')
    .action((skillName: string | undefined, options: {
      global?: boolean; local?: boolean; all?: boolean; json?: boolean; search?: string; env?: string
    }) => {
      ensureGlobalDir()
      const search = options.search ?? skillName
      const filter = options.env === undefined ? undefined : discoveryFilter(options.env)
      const project = options.all || !options.global ? listSkills(false, search, filter) : undefined
      const global = options.all || options.global ? listSkills(true, search, filter) : undefined

      if (options.json) {
        // Preserve the single-scope formats. --all emits one document with both scopes.
        console.log(JSON.stringify(project ? { project, global } : global, null, 2))
        return
      }
      if (project) printSkills(project, false)
      if (global) printSkills(global, true)
    })
}
