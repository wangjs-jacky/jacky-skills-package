import { expect, vi } from 'vitest'
import { cac } from 'cac'

export async function command(...args: string[]) {
  const cli = cac('j-skills')
  const { registerAddCommand } = await import('../../src/commands/add')
  registerAddCommand(cli)
  const { registerInstallCommand } = await import('../../src/commands/install')
  const { registerUninstallCommand } = await import('../../src/commands/uninstall')
  const { registerListCommand } = await import('../../src/commands/list')
  const { registerScanAgentsCommand } = await import('../../src/commands/scan-agents')
  registerInstallCommand(cli)
  registerUninstallCommand(cli)
  registerListCommand(cli)
  registerScanAgentsCommand(cli)
  const out = vi.spyOn(console, 'log').mockImplementation(() => {}).mockClear()
  const warnings = vi.spyOn(console, 'warn').mockImplementation(() => {}).mockClear()
  cli.parse(['node', 'j-skills', ...args, '--json'], { run: false })
  const before = process.exitCode
  try {
    await cli.runMatchedCommand()
  } finally {
    process.exitCode = before
  }
  expect(out).toHaveBeenCalledTimes(1)
  return { json: JSON.parse(out.mock.calls[0][0]), warnings: warnings.mock.calls.flat().join('\n') }
}
