/**
 * 目标环境配置
 */
import { homedir } from 'os'
import { join, resolve } from 'path'
import { existsSync } from 'fs'

/**
 * 支持的目标环境类型
 * 官方文档: https://github.com/vercel-labs/skills#available-agents
 */
export type Environment =
  | 'amp'
  | 'antigravity'
  | 'augment'
  | 'claude-code'
  | 'openclaw'
  | 'cline'
  | 'codebuddy'
  | 'codex'
  | 'command-code'
  | 'continue'
  | 'crush'
  | 'cursor'
  | 'droid'
  | 'gemini-cli'
  | 'github-copilot'
  | 'goose'
  | 'junie'
  | 'iflow-cli'
  | 'kilo'
  | 'kiro-cli'
  | 'kode'
  | 'mcpjam'
  | 'mistral-vibe'
  | 'mux'
  | 'opencode'
  | 'openhands'
  | 'pi'
  | 'qoder'
  | 'qwen-code'
  | 'roo'
  | 'trae'
  | 'trae-cn'
  | 'windsurf'
  | 'zencoder'
  | 'neovate'
  | 'pochi'
  | 'adal'
  | 'kimi-cli'
  | 'hermes'
  | 'replit'

// Hosts route to the provider's native directory. The shared root is also
// selectable directly, but is not a separate native environment.
export type InstallTarget = Environment | 'shared'
export const sharedRoot = '.agents/skills/'
const shared: EnvironmentConfig = {
  name: 'shared',
  label: 'Shared skills (Orca)',
  globalPath: resolve(homedir(), sharedRoot),
  projectPaths: [sharedRoot],
  hint: 'Orca · Codex · Gemini CLI · .agents/skills',
}

export function claudeConfigDir(): string {
  return process.env.CLAUDE_CONFIG_DIR ? resolve(process.env.CLAUDE_CONFIG_DIR) : join(homedir(), '.claude')
}

/**
 * 环境配置
 */
export interface EnvironmentConfig {
  name: string
  label: string
  globalPath: string
  /** Discovery only. Never use as a new install target. */
  legacyGlobalPath?: string
  projectPaths: string[]
  hint?: string
}

/**
 * 环境配置映射
 *
 * 官方文档: https://github.com/vercel-labs/skills#available-agents
 */
export const ENVIRONMENTS: Record<Environment, EnvironmentConfig> = {
  amp: {
    name: 'amp',
    label: 'Amp',
    globalPath: join(homedir(), '.config', 'agents', 'skills'),
    projectPaths: ['.agents/skills/'],
  },
  antigravity: {
    name: 'antigravity',
    label: 'Antigravity',
    globalPath: join(homedir(), '.gemini', 'config', 'skills'),
    legacyGlobalPath: join(homedir(), '.gemini', 'antigravity', 'skills'),
    projectPaths: ['.agents/skills/', '.agent/skills/'],
    hint: 'AGY App + agy CLI + T3 Code AGY · ~/.gemini/config/skills',
  },
  augment: {
    name: 'augment',
    label: 'Augment',
    globalPath: join(homedir(), '.augment', 'skills'),
    projectPaths: ['.augment/skills/'],
  },
  'claude-code': {
    name: 'claude-code',
    label: 'Claude Code',
    globalPath: join(claudeConfigDir(), 'skills'),
    projectPaths: ['.claude/skills/'],
    hint: 'T3 Code / Orca · Claude Code provider · .claude/skills',
  },
  openclaw: {
    name: 'openclaw',
    label: 'OpenClaw',
    globalPath: join(homedir(), '.moltbot', 'skills'),
    projectPaths: ['skills/'],
  },
  cline: {
    name: 'cline',
    label: 'Cline',
    globalPath: join(homedir(), '.cline', 'skills'),
    projectPaths: ['.cline/skills/'],
  },
  codebuddy: {
    name: 'codebuddy',
    label: 'CodeBuddy',
    globalPath: join(homedir(), '.codebuddy', 'skills'),
    projectPaths: ['.codebuddy/skills/'],
  },
  codex: {
    name: 'codex',
    label: 'Codex',
    globalPath: join(process.env.CODEX_HOME ? resolve(process.env.CODEX_HOME) : join(homedir(), '.codex'), 'skills'),
    projectPaths: [sharedRoot, '.codex/skills/'],
    hint: 'T3 Code / Orca · Codex provider · shared or $CODEX_HOME/skills',
  },
  'command-code': {
    name: 'command-code',
    label: 'Command Code',
    globalPath: join(homedir(), '.commandcode', 'skills'),
    projectPaths: ['.commandcode/skills/'],
  },
  continue: {
    name: 'continue',
    label: 'Continue',
    globalPath: join(homedir(), '.continue', 'skills'),
    projectPaths: ['.continue/skills/'],
  },
  crush: {
    name: 'crush',
    label: 'Crush',
    globalPath: join(homedir(), '.config', 'crush', 'skills'),
    projectPaths: ['.crush/skills/'],
  },
  cursor: {
    name: 'cursor',
    label: 'Cursor',
    globalPath: join(homedir(), '.cursor', 'skills'),
    projectPaths: ['.cursor/skills/'],
  },
  droid: {
    name: 'droid',
    label: 'Droid',
    globalPath: join(homedir(), '.factory', 'skills'),
    projectPaths: ['.factory/skills/'],
  },
  'gemini-cli': {
    name: 'gemini-cli',
    label: 'Gemini CLI',
    globalPath: join(homedir(), '.gemini', 'skills'),
    hint: 'Gemini CLI · ~/.gemini/skills or shared ~/.agents/skills',
    projectPaths: [sharedRoot, '.gemini/skills/'],
  },
  'github-copilot': {
    name: 'github-copilot',
    label: 'GitHub Copilot',
    globalPath: join(homedir(), '.copilot', 'skills'),
    projectPaths: ['.agents/skills/'],
  },
  goose: {
    name: 'goose',
    label: 'Goose',
    globalPath: join(homedir(), '.config', 'goose', 'skills'),
    projectPaths: ['.goose/skills/'],
  },
  junie: {
    name: 'junie',
    label: 'Junie',
    globalPath: join(homedir(), '.junie', 'skills'),
    projectPaths: ['.junie/skills/'],
  },
  'iflow-cli': {
    name: 'iflow-cli',
    label: 'iFlow CLI',
    globalPath: join(homedir(), '.iflow', 'skills'),
    projectPaths: ['.iflow/skills/'],
  },
  kilo: {
    name: 'kilo',
    label: 'Kilo Code',
    globalPath: join(homedir(), '.kilocode', 'skills'),
    projectPaths: ['.kilocode/skills/'],
  },
  'kiro-cli': {
    name: 'kiro-cli',
    label: 'Kiro CLI',
    globalPath: join(homedir(), '.kiro', 'skills'),
    projectPaths: ['.kiro/skills/'],
  },
  kode: {
    name: 'kode',
    label: 'Kode',
    globalPath: join(homedir(), '.kode', 'skills'),
    projectPaths: ['.kode/skills/'],
  },
  mcpjam: {
    name: 'mcpjam',
    label: 'MCPJam',
    globalPath: join(homedir(), '.mcpjam', 'skills'),
    projectPaths: ['.mcpjam/skills/'],
  },
  'mistral-vibe': {
    name: 'mistral-vibe',
    label: 'Mistral Vibe',
    globalPath: join(homedir(), '.vibe', 'skills'),
    projectPaths: ['.vibe/skills/'],
  },
  mux: {
    name: 'mux',
    label: 'Mux',
    globalPath: join(homedir(), '.mux', 'skills'),
    projectPaths: ['.mux/skills/'],
  },
  opencode: {
    name: 'opencode',
    label: 'OpenCode',
    globalPath: join(homedir(), '.config', 'opencode', 'skills'),
    projectPaths: ['.agents/skills/'],
  },
  openhands: {
    name: 'openhands',
    label: 'OpenHands',
    globalPath: join(homedir(), '.openhands', 'skills'),
    projectPaths: ['.openhands/skills/'],
  },
  pi: {
    name: 'pi',
    label: 'Pi',
    globalPath: join(homedir(), '.pi', 'agent', 'skills'),
    projectPaths: ['.pi/skills/'],
  },
  qoder: {
    name: 'qoder',
    label: 'Qoder',
    globalPath: join(homedir(), '.qoder', 'skills'),
    projectPaths: ['.qoder/skills/'],
  },
  'qwen-code': {
    name: 'qwen-code',
    label: 'Qwen Code',
    globalPath: join(homedir(), '.qwen', 'skills'),
    projectPaths: ['.qwen/skills/'],
  },
  roo: {
    name: 'roo',
    label: 'Roo Code',
    globalPath: join(homedir(), '.roo', 'skills'),
    projectPaths: ['.roo/skills/'],
  },
  trae: {
    name: 'trae',
    label: 'Trae',
    globalPath: join(homedir(), '.trae', 'skills'),
    projectPaths: ['.trae/skills/'],
  },
  'trae-cn': {
    name: 'trae-cn',
    label: 'Trae CN',
    globalPath: join(homedir(), '.trae-cn', 'skills'),
    projectPaths: ['.trae/skills/'],
  },
  windsurf: {
    name: 'windsurf',
    label: 'Windsurf',
    globalPath: join(homedir(), '.codeium', 'windsurf', 'skills'),
    projectPaths: ['.windsurf/skills/'],
  },
  zencoder: {
    name: 'zencoder',
    label: 'Zencoder',
    globalPath: join(homedir(), '.zencoder', 'skills'),
    projectPaths: ['.zencoder/skills/'],
  },
  neovate: {
    name: 'neovate',
    label: 'Neovate',
    globalPath: join(homedir(), '.neovate', 'skills'),
    projectPaths: ['.neovate/skills/'],
  },
  pochi: {
    name: 'pochi',
    label: 'Pochi',
    globalPath: join(homedir(), '.pochi', 'skills'),
    projectPaths: ['.pochi/skills/'],
  },
  adal: {
    name: 'adal',
    label: 'AdaL',
    globalPath: join(homedir(), '.adal', 'skills'),
    projectPaths: ['.adal/skills/'],
  },
  'kimi-cli': {
    name: 'kimi-cli',
    label: 'Kimi Code CLI',
    globalPath: join(homedir(), '.config', 'agents', 'skills'),
    projectPaths: ['.agents/skills/'],
  },
  hermes: {
    name: 'hermes',
    label: 'Hermes Agent',
    globalPath: join(homedir(), '.hermes', 'skills'),
    projectPaths: ['.hermes/skills/'],
  },
  replit: {
    name: 'replit',
    label: 'Replit',
    globalPath: join(homedir(), '.config', 'agents', 'skills'),
    projectPaths: ['.agents/skills/'],
  },
}

/**
 * 获取环境目标路径（全局）
 */
export function getGlobalEnvPath(env: InstallTarget): string {
  return getEnvConfig(env).globalPath
}

/**
 * 获取项目级环境路径列表
 */
export function getProjectEnvPaths(env: InstallTarget, projectDir: string = process.cwd()): string[] {
  return getEnvConfig(env).projectPaths.map((p) => join(projectDir, p))
}

/**
 * 获取第一个存在的项目级环境路径
 */
export function getFirstExistingProjectPath(env: InstallTarget, projectDir: string = process.cwd()): string {
  const paths = getProjectEnvPaths(env, projectDir)
  for (const path of paths) {
    if (existsSync(path)) {
      return path
    }
  }
  // 如果都不存在，返回第一个（作为默认创建路径）
  return paths[0]
}

/**
 * 获取支持的环境列表
 */
export function getAllowedEnvironments(): Environment[] {
  return Object.keys(ENVIRONMENTS) as Environment[]
}

/**
 * 获取环境配置
 */
export function getEnvConfig(env: InstallTarget): EnvironmentConfig {
  return env === 'shared' ? shared : ENVIRONMENTS[env]
}

// Discovery order is independent of the default write location.
export function getDiscoveryPaths(env: InstallTarget, global: boolean, projectDir = process.cwd()): string[] {
  if (!global) return getProjectEnvPaths(env, projectDir)
  const native = getGlobalEnvPath(env)
  return env === 'codex' || env === 'gemini-cli' ? [shared.globalPath, native] : [native]
}

/**
 * 检查环境路径是否存在
 */
export function checkEnvPathExists(env: InstallTarget, global: boolean = false): boolean {
  const legacy = getEnvConfig(env).legacyGlobalPath
  return getDiscoveryPaths(env, global).some(path => existsSync(path)) ||
    !!(global && legacy && existsSync(legacy))
}

/**
 * 获取用于 @clack/prompts multiselect 的选项列表
 */
export function getEnvOptions() {
  const targets: InstallTarget[] = ['shared', ...getAllowedEnvironments()]
  return targets.map((env) => {
    const config = getEnvConfig(env)
    return {
      value: env,
      label: config.label,
      hint: config.hint,
    }
  })
}

const hostTargets = new Map<string, InstallTarget>([
  ['orca', 'shared'],
  ['t3code', 'codex'],
  ['t3code:codex', 'codex'],
  ['t3code:claude-code', 'claude-code'],
  ['t3code:antigravity', 'antigravity'],
  ['orca:claude-code', 'claude-code'],
  ['orca:codex', 'shared'],
  ['orca:gemini-cli', 'shared'],
  ['orca:antigravity', 'antigravity'],
])

export const targetHelp = 'Comma-separated targets, e.g. shared (Orca), codex, gemini-cli, claude-code, t3code (Codex), t3code:claude-code or t3code:antigravity'

function normalizeTarget(raw: string) {
  return raw.trim().toLowerCase().replace(/^t3-code(?=:|$)/, 't3code')
}

// T3's AGY reader also sees compatibility roots that are never AGY write targets.
export function discoveryFilter(envString: string): string[] {
  return envString.split(',').flatMap(raw => {
    const target = normalizeTarget(raw)
    return target === 't3code:antigravity' ? [target] : parseEnvironments(raw)
  })
}

export function parseEnvironments(envString: string): InstallTarget[] {
  const valid = new Set<InstallTarget>()
  for (const raw of envString.split(',')) {
    const name = normalizeTarget(raw)
    const env = hostTargets.get(name) ?? name
    if (env === 'shared' || Object.hasOwn(ENVIRONMENTS, env)) {
      valid.add(env as InstallTarget)
    } else {
      console.warn(`Unknown environment: ${raw}`)
    }
  }
  return [...valid]
}
