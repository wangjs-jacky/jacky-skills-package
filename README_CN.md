# j-skills

> 统一管理零散 Agent Skills 的注册中心 - 一次 link，到处 install

[![npm version](https://img.shields.io/npm/v/@wangjs-jacky/j-skills.svg)](https://www.npmjs.com/package/@wangjs-jacky/j-skills)
[![npm downloads](https://img.shields.io/npm/dm/@wangjs-jacky/j-skills.svg)](https://www.npmjs.com/package/@wangjs-jacky/j-skills)
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](https://opensource.org/licenses/MIT)
[![GitHub stars](https://img.shields.io/github/stars/wangjs-jacky/jacky-skills-package.svg)](https://github.com/wangjs-jacky/jacky-skills-package/stargazers)

[English](./README.md)

## 问题背景

如果你开发 Agent Skills，可能遇到过这些问题：

- **技能分散**：你的 skills 散落在多个项目中
- **手动复制**：安装到不同 agent 需要手动复制文件
- **更新地狱**：更新一个 skill 意味着重新复制到每个环境
- **缺乏全局视图**：很难看清你有哪些 skills，以及它们装在哪里

## 解决方案

j-skills 通过**两步工作流**解决这个问题：

```
┌─────────────────┐      ┌─────────────────┐      ┌─────────────────┐
│   你的 Skills    │      │  j-skills       │      │  35+ Agents     │
│   (分散各处)     │ ───► │  注册中心        │ ───► │  (到处都是)      │
│                 │ link │  (统一管理)      │ inst │                 │
└─────────────────┘      └─────────────────┘      └─────────────────┘
```

1. **`j-skills link`** - 将本地 skills 注册到中心注册表
2. **`j-skills install`** - 分发到 35+ 个 agent 环境中的任意一个

## 架构图

```mermaid
graph TB
    subgraph "你的本地 Skills"
        S1[skill-a/]
        S2[skill-b/]
        S3[skill-c/]
    end

    subgraph "j-skills 注册中心"
        R[~/.j-skills/linked/]
    end

    subgraph "项目级"
        P1[.claude/skills/]
        P2[.cursor/skills/]
        P3[.cline/skills/]
    end

    subgraph "全局级"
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

## 工作原理

### 第一步：Link 你的 Skills

将本地 skill 目录注册到 j-skills 注册中心：

```bash
# 进入你的 skill 目录
cd ~/projects/my-awesome-skill

# 注册到中心
j-skills link

# 现在它已经在注册中心了！
j-skills link --list
```

**发生了什么**：在 `~/.j-skills/linked/<skill-name>` 创建了一个软链接，指向你的原始 skill 目录。

### 第二步：Install 到 Agents

将注册的 skills 安装到任意支持的环境：

```bash
# 安装到当前项目
j-skills install my-awesome-skill

# 全局安装（所有项目都可用）
j-skills install my-awesome-skill --global

# 安装到指定环境
j-skills install my-awesome-skill --env claude-code,cursor,windsurf
```

### 第三步：确认更新方式

软链接直接指向源码，修改源文件后即可读到新内容。复制安装保留独立快照，重复安装会复用已有副本。需要刷新受管副本时，先核对作用域并备份本地修改，再卸载并重新安装。用 `j-skills list --all` 查看实际安装位置。

## 为什么用软链接？

| 方式 | 磁盘空间 | 更新方式 | 管理方式 |
|------|---------|---------|---------|
| 复制文件 | ❌ 多份副本 | ❌ 手动更新 | ❌ 分散管理 |
| 软链接 | ✅ 零复制 | ✅ 即时同步 | ✅ 集中管理 |

## 安装

```bash
# 全局安装
npm install -g @wangjs-jacky/j-skills

# 或使用 npx（无需安装）
npx @wangjs-jacky/j-skills <command>
```

## npm 包

本包已发布到 npm：[`@wangjs-jacky/j-skills`](https://www.npmjs.com/package/@wangjs-jacky/j-skills)

```bash
# 查看包信息
npm info @wangjs-jacky/j-skills
```

## 命令

### `link` - 注册 Skills

```bash
# 注册当前目录（必须包含 SKILL.md）
j-skills link

# 注册指定目录
j-skills link /path/to/skill

# 列出所有已注册的 skills
j-skills link --list

# 取消注册
j-skills link --unlink <skill-name>
```

### `install` - 分发 Skills

```bash
# 交互式安装（选择环境）
j-skills install <skill-name>

# 安装到当前项目
j-skills install <skill-name>

# 全局安装
j-skills install <skill-name> --global

# 安装到指定环境
j-skills install <skill-name> --env claude-code,cursor

# 显示详细日志
j-skills install <skill-name> --verbose
```

### `uninstall` - 移除 Skills

```bash
# 交互式卸载
j-skills uninstall <skill-name>

# 全局卸载
j-skills uninstall <skill-name> --global

# 跳过确认
j-skills uninstall <skill-name> --yes
```

### `list` - 查看 Skills

```bash
# 列出项目级 skills
j-skills list

# 列出全局 skills
j-skills list --global

# 列出所有 skills
j-skills list --all

# 搜索 skills
j-skills list --search <keyword>

# JSON 输出
j-skills list --json
```

### `config` - 管理配置

```bash
# 查看配置
j-skills config

# 设置默认环境
j-skills config set defaultEnvironments '["claude-code","cursor"]'

# 设置自动确认
j-skills config set autoConfirm true
```

## 支持的 Agents (35+)

j-skills 遵循 [Vercel Skills 规范](https://github.com/vercel-labs/skills#available-agents)：

| Agent | 项目路径 | 全局路径 |
|-------|---------|----------|
| 共享目录（`shared`、`orca`） | `.agents/skills/` | `~/.agents/skills/` |
| T3 Code（`t3code`） | 按 provider 选择，下文列出对应参数 | 同左 |
| Codex（`codex`） | `.agents/skills/`，兼容 `.codex/skills/` | 共享目录和 `$CODEX_HOME/skills/`，后者默认是 `~/.codex/skills/` |
| Claude Code（`claude-code`） | `.claude/skills/` | `~/.claude/skills/`，可由 `$CLAUDE_CONFIG_DIR/skills/` 覆盖 |
| Cursor | `.cursor/skills/` | `~/.cursor/skills/` |
| OpenCode | `.agents/skills/` | `~/.config/opencode/skills/` |
| Cline | `.cline/skills/` | `~/.cline/skills/` |
| Continue | `.continue/skills/` | `~/.continue/skills/` |
| Windsurf | `.windsurf/skills/` | `~/.codeium/windsurf/skills/` |
| GitHub Copilot | `.agents/skills/` | `~/.copilot/skills/` |
| Augment | `.augment/skills/` | `~/.augment/skills/` |
| Roo Code | `.roo/skills/` | `~/.roo/skills/` |
| Google Antigravity (`antigravity`) | `.agents/skills/` 优先，兼容 `.agent/skills/` | `~/.gemini/config/skills/` |
| Gemini CLI (`gemini-cli`) | `.agents/skills/`，兼容 `.gemini/skills/` | 共享目录和 `~/.gemini/skills/` |

### T3 Code、Orca 与共享技能

```bash
j-skills list --all --env t3code:codex,gemini-cli --json
j-skills install my-skill --global --env codex,gemini-cli
j-skills install my-skill --env t3code:claude-code
j-skills uninstall my-skill --global --env gemini-cli
```

- **选择宿主**。`t3code` 和 `t3code:codex` 选择 Codex。使用其他 provider 时指定 `t3code:claude-code` 或 `t3code:antigravity`。后者还会在列表中检查用户级 `~/.gemini/antigravity-cli/skills/` 和项目级 `.gemini/skills/`。这两个兼容目录只用于发现。`orca`、`orca:codex` 和 `orca:gemini-cli` 选择共享目录，`orca:claude-code`、`orca:antigravity` 选择对应专属目录。CLI 不会创建虚构的宿主目录，也不会自动读取当前会话的 provider。
- **选择安装位置**。单独全局安装 Codex 或 Gemini CLI 时先复用共享目录的已有入口，新增时默认写入各自的专属目录。两者一起选且没有已有专属安装时，只写一份 `~/.agents/skills/`。如果 Claude 的目录已链接到共享根，安装时也会合并。已有专属安装会保留，显式创建会遮蔽它的共享副本时会报冲突。`--all-env` 在单个安装和 `install --profile <name>` 中都选择全部原生环境。单用 `-y` 仍选 Claude Code、Cursor、OpenCode 和 Codex。
- **读懂列表**。`list --all --json` 按项目和全局分组，每个实际目录入口列一次。`availableTo` 表示可能读取它的环境，`installedFor` 来自当前作用域的安装记录，`realPath` 是实际来源，`sameSourceAs` 标出指向同一来源的其他入口。实际加载情况以宿主为准。`scan-agents` 只注册共享根里的外部来源，不会因此获得删除权限。
- **安全卸载**。`uninstall` 默认限当前项目，`--global` 限用户级，`--env` 可进一步缩小范围。其他环境或作用域仍引用时只解除指定引用。要移除共享目录的最后一份受管安装，核对 `list` 后显式使用 `j-skills uninstall my-skill --global --env codex --include-shared`。`-y` 只跳过询问。普通卸载保留手工安装、没有路径记录的旧安装、改过的副本、被替换的链接、来源注册和缓存。移除软链接时保留源文件。

### Antigravity 安装与迁移

Antigravity App 和 `agy` CLI 共用 `--env antigravity` 的全局目录。`agy` 还会读取 Gemini CLI 目录，App 不读取该目录。详见 [Google 的技能发现规则](https://antigravity.google/docs/customization-discovery/)。

```bash
j-skills list --global --search my-skill
j-skills config:set installMethod symlink
j-skills install my-skill --global --env antigravity
```

- **选择安装方式**。设置对后续安装生效，已有入口不会自动转换。若 `~/.gemini/config/skills.json` 已引用同一来源，通常可直接使用已有声明。`copy` 会产生不同的真实路径，可能额外消耗定制内容预算。CLI 会检查直接声明的 `entries`、`include_only` 和 `exclude`，不会展开 `inherits` 或改写清单。使用 `symlink` 可保留相同的真实路径并同步源码修改。
- **项目安装**。省略 `--global`。未设置安装方式时，AGY 项目安装会复制实际目录。项目外的软链接目标可能被跳过，请在 `agy` 中用 `/skills` 核对。
- **旧版迁移**。`list --global` 标出 `~/.gemini/antigravity/skills/` 下的旧安装，默认的 `scan-agents` 只提示迁移，不把它们注册为新来源。从独立源码重新安装并核对 `/skills` 后，才可用 `j-skills uninstall my-skill --global --legacy-antigravity` 单独删除旧版。普通卸载保留旧文件。提示写入 stderr，`--json` 结果写入 stdout。

<details>
<summary>查看全部 35+ Agents</summary>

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

j-skills 提供了可视化界面，更方便管理：

```bash
# 启动开发服务器
pnpm dev:all

# 或分别启动：
pnpm dev:server  # 后端 :3001
pnpm dev:web     # 前端 :5173
```

**功能特性：**
- 可视化 skill 浏览
- 一键安装/卸载
- SKILL.md 预览
- 源文件夹监控
- 设置管理

## 桌面应用

j-skills 也提供基于 Tauri 的原生桌面应用。

### 安装

从以下平台下载最新版本：
- [macOS (Apple Silicon)](https://github.com/wangjs-jacky/jacky-skills-package/releases)
- [macOS (Intel)](https://github.com/wangjs-jacky/jacky-skills-package/releases)

### 从源码构建

```bash
# 前置要求：Rust 和 Xcode Command Line Tools
pnpm install
pnpm build:macos
```

### 功能特性

- 原生桌面体验
- 离线支持
- Rust 后端带来的更好性能
- 未来：系统托盘集成
- 未来：文件监控自动同步

## Skill 格式

在你的 skill 目录中创建 `SKILL.md` 文件：

```markdown
---
name: my-skill
description: 简要描述这个 skill 的功能
---

# My Skill

给 AI agent 的详细指令...

## 使用方法

1. 第一步
2. 第二步
```

## 配置文件

配置文件：`~/.j-skills/config.json`

```json
{
  "defaultEnvironments": ["claude-code", "cursor"],
  "autoConfirm": false
}
```

## 对比

| 特性 | j-skills | 手动复制 | Vercel Skills |
|------|---------|---------|---------------|
| 中心注册 | ✅ | ❌ | ❌ |
| 一键安装 | ✅ | ❌ | ✅ |
| 热更新 | ✅ | ❌ | ❌ |
| 多环境 | ✅ | ❌ | ✅ |
| 可视化 GUI | ✅ | ❌ | ❌ |
| 35+ Agents | ✅ | - | ✅ |

## 许可证

MIT

## 相关资源

- [Vercel Skills 规范](https://github.com/vercel-labs/skills)
- [Claude Code 文档](https://docs.anthropic.com)
- [Agent Skills Directory](https://skills.sh)
