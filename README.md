# j-skills

> A unified registry for managing scattered Agent Skills - link once, install everywhere

[![npm version](https://img.shields.io/npm/v/@wangjs-jacky/j-skills.svg)](https://www.npmjs.com/package/@wangjs-jacky/j-skills)
[![npm downloads](https://img.shields.io/npm/dm/@wangjs-jacky/j-skills.svg)](https://www.npmjs.com/package/@wangjs-jacky/j-skills)
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](https://opensource.org/licenses/MIT)
[![GitHub stars](https://img.shields.io/github/stars/wangjs-jacky/jacky-skills-package.svg)](https://github.com/wangjs-jacky/jacky-skills-package/stargazers)

[中文文档](./README_CN.md)

## The Problem

If you develop Agent Skills, you've probably faced these issues:

- **Scattered Skills**: Your skills are spread across multiple projects
- **Manual Copying**: Installing to different agents requires copying files manually
- **Update Hell**: Updating a skill means re-copying to every environment
- **No Central View**: Hard to see what skills you have and where they're installed

## The Solution

j-skills solves this with a **two-step workflow**:

```
┌─────────────────┐      ┌─────────────────┐      ┌─────────────────┐
│   Your Skills   │      │  j-skills       │      │  35+ Agents     │
│   (scattered)   │ ───► │  Registry       │ ───► │  (everywhere)   │
│                 │ link │  (unified)      │ inst │                 │
└─────────────────┘      └─────────────────┘      └─────────────────┘
```

1. **`j-skills link`** - Register local skills to a central registry
2. **`j-skills install`** - Distribute to any of 35+ agent environments

## Architecture

```mermaid
graph TB
    subgraph "Your Local Skills"
        S1[skill-a/]
        S2[skill-b/]
        S3[skill-c/]
    end

    subgraph "j-skills Registry"
        R[~/.j-skills/linked/]
    end

    subgraph "Project Level"
        P1[.claude/skills/]
        P2[.cursor/skills/]
        P3[.cline/skills/]
    end

    subgraph "Global Level"
        G1[~/.claude/skills/]
        G2[~/.cursor/skills/]
        G3[~/.cline/skills/]
    end

    S1 -->|"j-skills link"| R
    S2 -->|"j-skills link"| R
    S3 -->|"j-skills link"| R

    R -->|"j-skills install"| P1
    R -->|"j-skills install"| P2
    R -->|"j-skills install --global"| G1
    R -->|"j-skills install --global"| G2
```

## How It Works

### Step 1: Link Your Skills

Register your local skill directories to the j-skills registry:

```bash
# Navigate to your skill directory
cd ~/projects/my-awesome-skill

# Link it to the registry
j-skills link

# Now it's in the registry!
j-skills link --list
```

**What happens**: A symlink is created in `~/.j-skills/linked/<skill-name>` pointing to your original skill directory.

### Step 2: Install to Agents

Install registered skills to any supported agent environment:

```bash
# Install to current project
j-skills install my-awesome-skill

# Install globally (available in all projects)
j-skills install my-awesome-skill --global

# Install to specific environments
j-skills install my-awesome-skill --env claude-code,cursor,windsurf
```

### Step 3: Check how updates reach the agent

Symlinks reflect edits to the source directory. A copy is a snapshot. A repeat install reuses it. To refresh a managed copy, check its scope and back up local edits before uninstalling and installing again. Run `j-skills list --all` to see the installed paths.

## Why Symlinks?

| Approach | Disk Space | Updates | Management |
|----------|------------|---------|------------|
| Copy files | ❌ Duplicates | ❌ Manual | ❌ Scattered |
| Symlinks | ✅ Zero copy | ✅ Instant | ✅ Centralized |

## Installation

```bash
# Global installation
npm install -g @wangjs-jacky/j-skills

# Or use npx (no installation required)
npx @wangjs-jacky/j-skills <command>
```

## npm Package

This package is published to npm as [`@wangjs-jacky/j-skills`](https://www.npmjs.com/package/@wangjs-jacky/j-skills).

```bash
# View package info
npm info @wangjs-jacky/j-skills
```

## Commands

### `link` - Register Skills

```bash
# Link current directory (must contain SKILL.md)
j-skills link

# Link specific directory
j-skills link /path/to/skill

# List all linked skills
j-skills link --list

# Unlink a skill
j-skills link --unlink <skill-name>
```

### `install` - Distribute Skills

```bash
# Interactive installation (select environments)
j-skills install <skill-name>

# Install to current project
j-skills install <skill-name>

# Install globally
j-skills install <skill-name> --global

# Install to specific environments
j-skills install <skill-name> --env claude-code,cursor

# Verbose output
j-skills install <skill-name> --verbose
```

### `uninstall` - Remove Skills

```bash
# Interactive uninstallation
j-skills uninstall <skill-name>

# Global uninstallation
j-skills uninstall <skill-name> --global

# Skip confirmation
j-skills uninstall <skill-name> --yes
```

### `list` - View Skills

```bash
# List project-level skills
j-skills list

# List global skills
j-skills list --global

# List all skills
j-skills list --all

# Search skills
j-skills list --search <keyword>

# JSON output
j-skills list --json
```

### `config` - Manage Settings

```bash
# View configuration
j-skills config

# Set default environments
j-skills config set defaultEnvironments '["claude-code","cursor"]'

# Set auto-confirm
j-skills config set autoConfirm true
```

## Supported Agents (35+)

j-skills follows the [Vercel Skills Specification](https://github.com/vercel-labs/skills#available-agents):

| Agent | Project Path | Global Path |
|-------|--------------|-------------|
| Shared skills (`shared`, `orca`) | `.agents/skills/` | `~/.agents/skills/` |
| T3 Code (`t3code`) | Selected provider, see below | Same provider routing |
| Codex (`codex`) | `.agents/skills/` and `.codex/skills/` | Shared root and `$CODEX_HOME/skills/` (default `~/.codex/skills/`) |
| Claude Code (`claude-code`) | `.claude/skills/` | `~/.claude/skills/` or `$CLAUDE_CONFIG_DIR/skills/` |
| Cursor | `.cursor/skills/` | `~/.cursor/skills/` |
| OpenCode | `.agents/skills/` | `~/.config/opencode/skills/` |
| Cline | `.cline/skills/` | `~/.cline/skills/` |
| Continue | `.continue/skills/` | `~/.continue/skills/` |
| Windsurf | `.windsurf/skills/` | `~/.codeium/windsurf/skills/` |
| GitHub Copilot | `.agents/skills/` | `~/.copilot/skills/` |
| Augment | `.augment/skills/` | `~/.augment/skills/` |
| Roo Code | `.roo/skills/` | `~/.roo/skills/` |
| Google Antigravity (`antigravity`) | `.agents/skills/` first, then `.agent/skills/` | `~/.gemini/config/skills/` |
| Gemini CLI (`gemini-cli`) | `.agents/skills/` and `.gemini/skills/` | Shared root and `~/.gemini/skills/` |

### T3 Code, Orca and shared skills

```bash
j-skills list --all --env t3code:codex,gemini-cli --json
j-skills install my-skill --global --env codex,gemini-cli
j-skills install my-skill --env t3code:claude-code
j-skills uninstall my-skill --global --env gemini-cli
```

- **Choose a provider.** `t3code` and `t3code:codex` select Codex. For other T3 Code sessions use `t3code:claude-code` or `t3code:antigravity`. The latter also lists the read-only compatibility paths `~/.gemini/antigravity-cli/skills/` and project `.gemini/skills/`. `orca`, `orca:codex` and `orca:gemini-cli` select the shared root. `orca:claude-code` and `orca:antigravity` select the corresponding native paths. The CLI uses the provider you specify and does not inspect a running session.
- **Install once.** An individual global Codex or Gemini CLI install reuses an existing shared entry, otherwise it defaults to the dedicated path. Selecting both together uses one `~/.agents/skills/` entry on a fresh install. A Claude directory linked to the same root also shares this entry. Existing native installs stay in place. A request to create a shared copy that would shadow one fails with a conflict. `--all-env` selects all native environments for a single skill or `install --profile <name>`. Using `-y` alone keeps the four defaults of Claude Code, Cursor, OpenCode and Codex.
- **Read the list.** `list --all --json` groups results by project and global scope, with one row per physical directory entry. `availableTo` indicates potential readers, `installedFor` shows recorded targets in that scope, and `realPath` identifies the resolved source. `sameSourceAs` marks a second link to a source already listed. Check the host for actual activation. `scan-agents` registers external shared sources without claiming ownership.
- **Uninstall safely.** The current project is the default scope. Use `--global` for the user scope and `--env` to narrow the selection. Removing one reference keeps entries still used by another target or scope. To remove the last managed shared entry after the example above, review `list` and run `j-skills uninstall my-skill --global --env codex --include-shared`. `-y` only skips confirmation. Ordinary uninstall preserves manual installs, older installs without path records, edited copies, replaced links, source registrations and caches. Unlinking a skill leaves its source intact.

### Installing and migrating Antigravity skills

Choose `--env antigravity` for a global install shared by the Antigravity App and `agy` CLI. The CLI also reads the Gemini CLI directory, which the App skips. See [Google's discovery rules](https://antigravity.google/docs/customization-discovery/).

```bash
j-skills list --global --search my-skill
j-skills config:set installMethod symlink
j-skills install my-skill --global --env antigravity
```

- **Installation method**. The setting applies to future installs. Existing entries keep their original method. If `~/.gemini/config/skills.json` already includes the source, that declaration may be enough. A `copy` creates a separate real path and can consume extra customization tokens. The warning checks direct `entries`, `include_only` and `exclude`. It skips `inherits` and leaves the manifest untouched. A `symlink` preserves the same real path and reflects edits.
- **Project installs**. Omit `--global`. Without a configured method, AGY project installs copy the source directory. Links outside the workspace may be skipped. Check `/skills` in `agy`.
- **Migration**. `list --global` marks installations under `~/.gemini/antigravity/skills/` as legacy. A default `scan-agents` warns without registering them. Reinstall from an independent source and verify with `/skills` before using `j-skills uninstall my-skill --global --legacy-antigravity` to remove only the old installation. Ordinary uninstall preserves legacy files. Warnings go to stderr so stdout stays parseable with `--json`.

<details>
<summary>View All 35+ Agents</summary>

- Amp / Kimi CLI / Replit - `.agents/skills/`
- OpenClaw - `skills/`
- CodeBuddy - `.codebuddy/skills/`
- Command Code - `.commandcode/skills/`
- Crush - `.crush/skills/`
- Droid - `.factory/skills/`
- Goose - `.goose/skills/`
- Junie - `.junie/skills/`
- iFlow CLI - `.iflow/skills/`
- Kilo Code - `.kilocode/skills/`
- Kiro CLI - `.kiro/skills/`
- Kode - `.kode/skills/`
- MCPJam - `.mcpjam/skills/`
- Mistral Vibe - `.vibe/skills/`
- Mux - `.mux/skills/`
- OpenHands - `.openhands/skills/`
- Pi - `.pi/skills/`
- Qoder - `.qoder/skills/`
- Qwen Code - `.qwen/skills/`
- Trae - `.trae/skills/`
- Zencoder - `.zencoder/skills/`
- Neovate - `.neovate/skills/`
- Pochi - `.pochi/skills/`
- AdaL - `.adal/skills/`

</details>

## Web GUI

j-skills includes a visual interface for easier management:

```bash
# Start development servers
pnpm dev:all

# Or separately:
pnpm dev:server  # Backend :3001
pnpm dev:web     # Frontend :5173
```

**Features:**
- Visual skill browser
- One-click install/uninstall
- SKILL.md preview
- Source folder monitoring
- Settings management

## Desktop App

j-skills is also available as a native desktop application powered by Tauri.

### Installation

Download the latest release for your platform:
- [macOS (Apple Silicon)](https://github.com/wangjs-jacky/jacky-skills-package/releases)
- [macOS (Intel)](https://github.com/wangjs-jacky/jacky-skills-package/releases)

### Build from Source

```bash
# Prerequisites: Rust and Xcode Command Line Tools
pnpm install
pnpm build:macos
```

### Features

- Native desktop experience
- Offline support
- Better performance with Rust backend
- Future: System tray integration
- Future: File watcher for automatic skill syncing

## Terminal Focus Extension

The `focus-terminal` extension enables precise terminal tab focusing in VSCode/Cursor via PID matching, used by the Monitor panel.

```bash
# Install from VSIX
code --install-extension packages/focus-terminal/focus-terminal-0.1.0.vsix
cursor --install-extension packages/focus-terminal/focus-terminal-0.1.0.vsix
```

**How it works**: When you click a session in the Monitor panel, j-skills sends a URI like `cursor://jackywjs.focus-terminal/focus?pid=123` to the IDE. The extension matches the PID against `terminal.processId` and focuses the exact terminal tab.

Download the latest release for your platform:
- [macOS (Apple Silicon)](https://github.com/wangjs-jacky/jacky-skills-package/releases)
- [macOS (Intel)](https://github.com/wangjs-jacky/jacky-skills-package/releases)

### Build from Source

```bash
# Prerequisites: Rust and Xcode Command Line Tools
pnpm install
pnpm build:macos
```

### Features

- Native desktop experience
- Offline support
- Better performance with Rust backend
- Future: System tray integration
- Future: File watcher for automatic skill syncing

## Skill Format

Create a `SKILL.md` file in your skill directory:

```markdown
---
name: my-skill
description: Brief description of what this skill does
---

# My Skill

Detailed instructions for the AI agent...

## Usage

1. First step
2. Second step
```

## Configuration

Config file: `~/.j-skills/config.json`

```json
{
  "defaultEnvironments": ["claude-code", "cursor"],
  "autoConfirm": false
}
```

## Comparison

| Feature | j-skills | Manual Copy | Vercel Skills |
|---------|----------|-------------|---------------|
| Central Registry | ✅ | ❌ | ❌ |
| One-command Install | ✅ | ❌ | ✅ |
| Hot-Reload | ✅ | ❌ | ❌ |
| Multi-environment | ✅ | ❌ | ✅ |
| Visual GUI | ✅ | ❌ | ❌ |
| 35+ Agents | ✅ | - | ✅ |

## License

MIT

## Resources

- [Vercel Skills Specification](https://github.com/vercel-labs/skills)
- [Claude Code Documentation](https://docs.anthropic.com)
- [Agent Skills Directory](https://skills.sh)
