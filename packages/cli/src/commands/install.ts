/**
 * install 命令 - 安装 skills 到项目或全局
 */
import { cac } from 'cac'
import * as p from '@clack/prompts'
import { resolve, basename } from 'path'
import { existsSync, lstatSync } from 'fs'
import {
  getLinkedDir,
  getGlobalSkillsDir,
  ensureGlobalDir,
} from '../lib/paths.js'
import { getSkill, readRegistry, writeRegistry, type RegistrySkill } from '../lib/registry.js'
import { validSkillName } from '../lib/installations.js'
import { installSkill } from '../lib/skill-installer.js'
import {
  getEnvConfig,
  targetHelp,
  getEnvOptions,
  parseEnvironments,
  getAllowedEnvironments,
  type InstallTarget,
} from '../lib/environments.js'
import {
  getClaudeSettingsPath,
  hasSkillHooks,
  hasSkillHooksInSettings,
  mergeSkillHooks,
} from '../lib/hooks.js'
import { success, error, info, warn, verbose } from '../lib/log.js'
import { setVerboseMode } from '../lib/log.js'
import { isCancel } from '@clack/prompts'
import {
  getProfile,
  getActiveProfile,
} from '../lib/profiles.js'
import { readConfig } from './config.js'
import {
  detectConflicts,
} from '../lib/conflicts.js'

/**
 * 默认安装环境（当使用 -y 但未指定 --env 时）
 */
const DEFAULT_ENVS: InstallTarget[] = ['claude-code', 'cursor', 'opencode', 'codex']

async function selectTargets(global: boolean, env: string | undefined, all: boolean, yes: boolean, json: boolean) {
  if (env !== undefined) {
    const targets = parseEnvironments(env)
    if (!targets.length) {
      const message = 'No valid environments specified.'
      if (json) console.log(JSON.stringify({ success: false, error: message }))
      else error(message)
      process.exitCode = 1
    }
    return targets
  }
  if (all) return getAllowedEnvironments()
  if (yes) return DEFAULT_ENVS

  p.intro(`Select target environments (${global ? 'global' : 'project'})`)
  const choices = getEnvOptions()
  const selected = await p.multiselect<string>({
    message: 'Where do you want to install?',
    options: choices,
    required: false,
  })
  if (isCancel(selected) || !selected.length) {
    p.cancel('Operation cancelled.')
    return []
  }
  return choices.map(option => option.value).filter(value => selected.includes(value))
}

/**
 * 查找 skill（优先 linked 和已注册的外部来源，兼容旧的全局缓存）
 */
export function findSkill(name: string): { path: string; source: 'linked' | 'global' | 'marketplace'; health?: 'broken' } | null {
  if (!validSkillName(name)) return null
  // 先查找 linked
  const linkedPath = resolve(getLinkedDir(), name)
  if (existsSync(linkedPath)) {
    return { path: linkedPath, source: 'linked' }
  }

  // 检查是否为断链的符号链接
  try {
    const stat = lstatSync(linkedPath, { throwIfNoEntry: false })
    if (stat?.isSymbolicLink()) {
      return { path: linkedPath, source: 'linked', health: 'broken' }
    }
  } catch {
    // 忽略
  }

  // 使用已注册的原始路径，避免旧缓存掩盖同源关系
  const registrySkill = getSkill(name)
  if (registrySkill && registrySkill.source === 'marketplace') {
    const skillPath = registrySkill.originPath || registrySkill.path
    if (existsSync(skillPath)) {
      return { path: skillPath, source: 'marketplace' }
    }
  }

  // 再查找 global
  const globalPath = resolve(getGlobalSkillsDir(), name)
  if (existsSync(globalPath)) {
    return { path: globalPath, source: 'global' }
  }

  return null
}

export function installToEnv(
  path: string,
  env: InstallTarget,
  global = false,
  projectDir = process.cwd()
): string {
  ensureGlobalDir()
  const skill = { name: basename(path), path, source: 'marketplace' as const }
  return installSkill(skill, [env], global, projectDir, readConfig().installMethod).get(env)!.path
}

export function installToTargets(
  skill: Pick<RegistrySkill, 'name' | 'path' | 'source'>,
  targets: InstallTarget[],
  global = false,
  projectDir = process.cwd(),
) {
  const placements = installSkill(skill, targets, global, projectDir, readConfig().installMethod)
  const claude = placements.get('claude-code')
  if (claude?.managed && hasSkillHooks(skill.path) && !hasSkillHooksInSettings(skill.name) &&
      mergeSkillHooks(skill.path, skill.name)) {
    const registry = readRegistry()
    registry.skills[skill.name].managedHooksPath = getClaudeSettingsPath()
    writeRegistry(registry)
  }
  return placements
}

/**
 * 注册 install 命令
 */
export function registerInstallCommand(cli: ReturnType<typeof cac>): void {
  cli
    .command('install [skill]', 'Install a skill to project or globally')
    .option('-g, --global', 'Install globally')
    .option('-e, --env <environments>', targetHelp)
    .option('-y, --yes', 'Skip confirmation prompts and use default environments')
    .option('--all-env', 'Install to all supported environments')
    .option('--profile [name]', 'Install all skills from a profile')
    .option('--skip-conflicts', 'Skip conflicting skills instead of prompting')
    .option('--verbose', 'Show detailed logs')
    .option('--json', 'Output as JSON')
    .action(
      async (
        skillName?: string,
        options?: {
          global?: boolean
          env?: string
          yes?: boolean
          allEnv?: boolean
          profile?: boolean | string
          skipConflicts?: boolean
          verbose?: boolean
          json?: boolean
        }
      ) => {
        ensureGlobalDir()

        if (options?.verbose) {
          setVerboseMode(true)
        }

        const isGlobal = options?.global || false
        const isYes = options?.yes || false
        const isAllEnv = options?.allEnv || false
        const isSkipConflicts = options?.skipConflicts || process.env.J_SKILLS_SKIP_CONFLICTS === '1'

        // 处理 profile 模式
        if (options?.profile !== undefined) {
          await handleProfileInstall({
            profileName: typeof options.profile === 'string' ? options.profile : undefined,
            isGlobal,
            isYes,
            isAllEnv,
            envStr: options?.env,
            isSkipConflicts,
            isJson: options?.json || false,
          })
          return
        }

        // 如果没有指定 skill 名称，显示帮助
        if (!skillName) {
          if (options?.json) {
            console.log(JSON.stringify({
              error: 'Skill name is required',
              usage: 'j-skills install <skill-name> [options]',
            }, null, 2))
            return
          }
          info('Usage: j-skills install <skill-name>')
          info('Options:')
          console.log('  -g, --global    Install globally')
          console.log(`  -e, --env       ${targetHelp}`)
          console.log('  -y, --yes       Skip prompts, use default environments')
          console.log('  --all-env       Install to all supported environments')
          console.log('  --profile       Install all skills from a profile')
          return
        }

        // 查找 skill
        const found = findSkill(skillName)
        if (!found) {
          if (options?.json) {
            console.log(JSON.stringify({
              success: false,
              error: `Skill "${skillName}" not found.`,
              hint: 'Try linking it first: j-skills link /path/to/skill',
            }, null, 2))
            process.exit(1)
          }
          error(`Skill "${skillName}" not found.`)
          info('Try linking it first: j-skills link /path/to/skill')
          process.exit(1)
        }

        // 断链检测
        if (found.health === 'broken') {
          if (options?.json) {
            console.log(JSON.stringify({
              success: false,
              error: `Skill "${skillName}" has a broken symlink.`,
              hint: 'Run `j-skills link --doctor` to fix.',
            }, null, 2))
            process.exit(1)
          }
          warn(`Skill "${skillName}" 的软链接已断裂。`)
          info('运行 j-skills link --doctor 修复。')
          process.exit(1)
        }

        verbose(`Found skill at: ${found.path} (source: ${found.source})`)

        const targetEnvs = await selectTargets(isGlobal, options?.env, isAllEnv, isYes, !!options?.json)
        if (!targetEnvs.length) return

        verbose(`Target environments: ${targetEnvs.join(', ')}`)
        verbose(`Install mode: ${isGlobal ? 'global' : 'project'}`)

        const projectDir = process.cwd()
        const s = options?.json ? undefined : p.spinner()
        s?.start('Installing skill...')

        let placements
        try {
          placements = installToTargets({ name: skillName, path: found.path, source: found.source }, targetEnvs, isGlobal, projectDir)
        } catch (err) {
          s?.stop('Installation failed.')
          const message = (err as Error).message
          if (options?.json) console.log(JSON.stringify({ success: false, error: message }, null, 2))
          else error(message)
          process.exitCode = 1
          return
        }

        s?.stop('Installed successfully!')

        // JSON 输出
        if (options?.json) {
          const environments = targetEnvs.map((env) => {
            const config = getEnvConfig(env)
            return {
              name: env,
              label: config.label,
              scope: isGlobal ? 'global' : 'project',
              ...placements.get(env),
            }
          })

          console.log(JSON.stringify({
            success: true,
            skill: {
              name: skillName,
              source: found.source,
              scope: isGlobal ? 'global' : 'project',
            },
            installedTo: environments,
          }, null, 2))
          return
        }

        // 显示安装位置
        const envLabels = targetEnvs
          .map((env) => {
            const config = getEnvConfig(env)
            return isGlobal ? `${config.label} (global)` : `${config.label} (project)`
          })
          .join(', ')

        success(`Installed "${skillName}" to: ${envLabels}`)

        const shown = new Set<string>()
        for (const { path, reused, managed } of placements.values()) {
          if (shown.has(path)) continue
          shown.add(path)
          const status = !managed ? ' (reused, unmanaged)' : reused ? ' (reused)' : ''
          console.log(`  ${path}${status}`)
        }
      }
    )
}

/**
 * Profile 批量安装选项
 */
interface ProfileInstallOptions {
  profileName?: string
  isGlobal: boolean
  isYes: boolean
  isAllEnv: boolean
  envStr?: string
  isSkipConflicts: boolean
  isJson: boolean
}

/**
 * 处理 profile 批量安装
 */
async function handleProfileInstall(options: ProfileInstallOptions): Promise<void> {
  const { profileName, isGlobal, isYes, isAllEnv, envStr, isSkipConflicts, isJson } = options
  const warning = isJson ? console.warn : warn

  const targetEnvs = await selectTargets(isGlobal, envStr, isAllEnv, isYes, isJson)
  if (!targetEnvs.length) return

  verbose(`Target environments: ${targetEnvs.join(', ')}`)

  // 解析 profile
  let resolvedProfileName = profileName
  if (!resolvedProfileName) {
    const activeInfo = getActiveProfile()
    if (!activeInfo) {
      if (isJson) {
        console.log(JSON.stringify({ success: false, error: 'No active profile. Use --profile <name> or activate a profile first.' }, null, 2))
        process.exit(1)
      }
      error('No active profile. Use --profile <name> or activate a profile first.')
      process.exit(1)
    }
    resolvedProfileName = activeInfo.profile.name
  }

  const profile = getProfile(resolvedProfileName)
  if (!profile) {
    if (isJson) {
      console.log(JSON.stringify({ success: false, error: `Profile "${resolvedProfileName}" not found.` }, null, 2))
      process.exit(1)
    }
    error(`Profile "${resolvedProfileName}" not found.`)
    process.exit(1)
  }

  verbose(`Using profile: ${profile.name}`)

  // 构建 skill 列表
  let skillNames: string[] = profile.skills.include

  // default profile 且 include 为空 → 使用所有 linked skills
  if (profile.name === 'default' && skillNames.length === 0) {
    const { listSkills } = await import('../lib/registry.js')
    skillNames = listSkills({ source: 'linked' }).map((s) => s.name)
    verbose(`Default profile fallback: using all ${skillNames.length} linked skills`)
  }

  if (skillNames.length === 0) {
    if (isJson) {
      console.log(JSON.stringify({ success: true, profile: profile.name, installed: [], message: 'No skills to install.' }, null, 2))
      return
    }
    info(`Profile "${profile.name}" has no skills to install.`)
    return
  }

  // 过滤掉不可用的 skills
  const availableSkills: { name: string; path: string; source: 'linked' | 'global' | 'marketplace' }[] = []
  const missingSkills: string[] = []
  const brokenSkills: string[] = []

  for (const name of skillNames) {
    const found = findSkill(name)
    if (!found) {
      missingSkills.push(name)
    } else if (found.health === 'broken') {
      brokenSkills.push(name)
    } else {
      availableSkills.push({ name, path: found.path, source: found.source })
    }
  }

  if (missingSkills.length > 0) {
    warning(`Skills not found (skipped): ${missingSkills.join(', ')}`)
  }
  if (brokenSkills.length > 0) {
    warning(`Skills with broken links (skipped): ${brokenSkills.join(', ')}`)
  }

  if (availableSkills.length === 0) {
    if (isJson) {
      console.log(JSON.stringify({ success: false, error: 'No available skills to install from profile.' }, null, 2))
      process.exit(1)
    }
    error('No available skills to install from profile.')
    process.exit(1)
  }

  // 冲突检测：同一 category 的多个 skill 视为冲突
  const conflicts = detectConflicts(availableSkills.map((s) => s.name))

  if (conflicts.conflicts.length > 0) {
    for (const group of conflicts.conflicts) {
      warning(`Multiple ${group.category} skills detected: ${group.skills.join(', ')}`)
    }

    if (isSkipConflicts || isYes) {
      // 自动跳过所有冲突 skills
      for (const group of conflicts.conflicts) {
        warning(`Skipping ${group.category} skills: ${group.skills.join(', ')}`)
        for (const name of group.skills) {
          const idx = availableSkills.findIndex((s) => s.name === name)
          if (idx >= 0) availableSkills.splice(idx, 1)
        }
      }
    } else {
      // 交互式解决冲突：每个 category 选择一个保留
      for (const group of conflicts.conflicts) {
        const options = group.skills.map((name) => ({ value: name, label: name }))
        options.push({ value: 'skip-all', label: `Skip all ${group.category} skills` })

        const choice = await p.select({
          message: `Multiple ${group.category} skills conflict. Which one to keep?`,
          options,
        })

        if (isCancel(choice)) {
          p.cancel('Operation cancelled.')
          process.exit(0)
        }

        if (choice === 'skip-all') {
          for (const name of group.skills) {
            const idx = availableSkills.findIndex((s) => s.name === name)
            if (idx >= 0) availableSkills.splice(idx, 1)
          }
        } else {
          // 保留选中的，移除同 category 的其他 skills
          for (const name of group.skills) {
            if (name !== choice) {
              const idx = availableSkills.findIndex((s) => s.name === name)
              if (idx >= 0) availableSkills.splice(idx, 1)
            }
          }
        }
      }
    }
  }

  if (availableSkills.length === 0) {
    if (isJson) {
      console.log(JSON.stringify({ success: false, error: 'All skills were skipped due to conflicts or unavailability.' }, null, 2))
      process.exit(1)
    }
    error('All skills were skipped due to conflicts or unavailability.')
    process.exit(1)
  }

  // 开始安装
  const projectDir = process.cwd()
  const s = isJson ? undefined : p.spinner()
  s?.start(`Installing ${availableSkills.length} skills from profile "${profile.name}"...`)

  const installed: { name: string; environments: string[] }[] = []
  const failed: { name: string; error: string }[] = []

  for (const skill of availableSkills) {
    try {
      installToTargets(skill, targetEnvs, isGlobal, projectDir)
      installed.push({ name: skill.name, environments: targetEnvs })
    } catch (err) {
      failed.push({ name: skill.name, error: (err as Error).message })
    }
  }

  s?.stop(`Installed ${installed.length}/${availableSkills.length} skills.`)

  if (failed.length > 0) {
    process.exitCode = 1
    for (const f of failed) {
      error(`Failed to install "${f.name}": ${f.error}`)
    }
  }

  if (isJson) {
    console.log(JSON.stringify({
      success: failed.length === 0,
      profile: profile.name,
      installed: installed.map((i) => ({ name: i.name, environments: i.environments })),
      failed: failed.map((f) => ({ name: f.name, error: f.error })),
      skipped: [...missingSkills, ...brokenSkills],
    }, null, 2))
    return
  }

  success(`Installed ${installed.length} skills from profile "${profile.name}".`)
  for (const i of installed) {
    info(`  ✓ ${i.name} → ${i.environments.join(', ')}`)
  }

  if (missingSkills.length > 0 || brokenSkills.length > 0) {
    info(`\nSkipped ${missingSkills.length + brokenSkills.length} unavailable skills.`)
  }
}
