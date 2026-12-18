---
name: j-skills
description: CLI tool for managing Agent Skills - link, install, and manage skills across 35+ coding agent environments
---

# j-skills

j-skills 是一个用于管理 Agent Skills 的命令行工具，支持 Claude Code、Cursor、OpenCode 等 35+ 个主流 AI 编码助手。

## 功能特性

- **多环境支持** - 支持 35+ 个主流 AI 编码助手
- **软链接管理** - 使用符号链接实现本地开发热更新
- **统一管理** - 一条命令安装到多个环境
- **交互式界面** - 友好的命令行交互体验
- **结构化输出** - 所有命令支持 `--json` 输出，便于 LLM 解析

## 支持的 Agents

Claude Code, Cursor, OpenCode, Cline, Continue, Codex, GitHub Copilot, Augment, Roo Code, Windsurf, Amp, Kimi CLI, Replit, Antigravity, OpenClaw, CodeBuddy, Command Code, Crush, Droid, Gemini CLI, Goose, Junie, iFlow CLI, Kilo Code, Kiro CLI, Kode, MCPJam, Mistral Vibe, Mux, OpenHands, Pi, Qoder, Qwen Code, Trae, Trae CN, Zencoder, Neovate, Pochi, AdaL

## 命令

### link - 链接本地 skill

将本地 skill 目录链接到全局注册表，使用软链接实现热更新。

```bash
# 链接当前目录（必须包含 SKILL.md）
j-skills link

# 链接指定目录
j-skills link /path/to/skill

# 列出已链接的 skills
j-skills link --list

# 取消链接
j-skills link --unlink <skill-name>

# JSON 输出（LLM 友好）
j-skills link --list --json
```

JSON 输出示例：
```json
{
  "skills": [
    {
      "name": "my-skill",
      "path": "/Users/dev/my-skill",
      "source": "linked",
      "installedAt": "2024-01-15T10:30:00.000Z"
    }
  ]
}
```

### install - 安装 skill

将 skill 安装到指定环境的**项目**或**全局**目录。不传 `--global` 时为当前项目，传 `--global` 时为用户全局（对所有项目生效）。

```bash
# 当前项目安装（默认）
j-skills install <skill-name> --env claude-code,cursor

# 全局安装
j-skills install <skill-name> --global --env claude-code,cursor

# 交互式选择环境，默认作用域为当前项目
j-skills install <skill-name>

# JSON 输出
j-skills install <skill-name> --env codex --json
```

### uninstall - 卸载 skill

从已安装的环境中移除 skill。不传 `--global` 则只卸当前项目，传 `--global` 则只卸全局。先确认目标作用域。

```bash
# 当前项目卸载
j-skills uninstall <skill-name> --local

# 全局卸载
j-skills uninstall <skill-name> --global --yes

# 交互式卸载
j-skills uninstall <skill-name>

# JSON 输出
j-skills uninstall <skill-name> --local --yes --json
```

### list - 列出 skills

查看已安装的 skills。

```bash
# 列出项目级 skills（默认）
j-skills list

# 列出全局 skills
j-skills list --global

# 列出所有 skills（项目 + 全局）
j-skills list --all

# 搜索 skills
j-skills list --search <keyword>

# JSON 输出（LLM 友好）
j-skills list --all --json
```

`list --all --json` 输出节选
```json
{
  "project": {
    "frontend-design": {
      "name": "frontend-design",
      "environments": [
        { "name": "claude-code", "label": "Claude Code", "path": ".claude/skills/frontend-design" },
        { "name": "cursor", "label": "Cursor", "path": ".cursor/skills/frontend-design" }
      ]
    }
  },
  "global": {
    "web-design-guidelines": {
      "name": "web-design-guidelines",
      "environments": [
        { "name": "claude-code", "label": "Claude Code", "path": "~/.claude/skills/web-design-guidelines" }
      ]
    }
  }
}
```

### config - 配置管理

管理全局配置。

```bash
# 查看配置
j-skills config:list
```

## 路径规范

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
| Google Antigravity (`antigravity`) | `.agents/skills/` 优先，兼容 `.agent/skills/` | `~/.gemini/config/skills/` |
| Gemini CLI (`gemini-cli`) | `.agents/skills/`，兼容 `.gemini/skills/` | 共享目录和 `~/.gemini/skills/` |

### 多环境安装与卸载

- T3 Code 按 provider 选 `t3code:codex`、`t3code:claude-code` 或 `t3code:antigravity`。`t3code` 简写固定指 Codex。T3 的 AGY 还会列出 `~/.gemini/antigravity-cli/skills/` 和项目 `.gemini/skills/`，这两处只用于兼容发现。
- `orca`、`orca:codex`、`orca:gemini-cli` 对应 `shared`。Orca 的 Claude Code 和 AGY 按 `orca:claude-code`、`orca:antigravity` 安装。Claude 只在自身目录实际链接到共享根时才共用这一份。
- 先用 `j-skills list --all --env codex,gemini-cli --json` 查找。`availableTo` 表示可能的读取方，`installedFor` 表示已记录的安装目标。用 `realPath` 和 `sameSourceAs` 核对同源链接，再从实际宿主确认加载。`scan-agents` 只注册外部来源。
- 单选 Codex 或 Gemini CLI 时先复用共享入口，新增全局安装默认用专属目录。干净环境用 `j-skills install my-skill --global --env codex,gemini-cli` 只写一次共享目录。已有同名异源、断链或修改过的副本时保留原件。安装结果中的 `reused` 和 `managed` 分别表示复用了已有入口和有可核对的安装记录。
- `--all-env` 对单个 skill 和 Profile 都展开全部原生环境。单独 `-y` 沿用 Claude Code、Cursor、OpenCode 和 Codex。
- 用 `uninstall my-skill --global --env gemini-cli` 只移除该环境引用。共享目录的最后一份受管安装须明确加 `--include-shared`，`-y` 不会绕过保护。无路径记录、被改动或替换、仍作来源的条目都保留。卸载不会删除原始仓库、全局缓存或取消来源注册。

### Google Antigravity（AGY）

- App 与 `agy` CLI 共用的全局安装命令是 `j-skills install <skill-name> --global --env antigravity`。Gemini CLI 选 `--env gemini-cli`。只有 `agy` CLI 也读取该目录，不能据此推断 App 可见。参见 [Google 的技能发现规则](https://antigravity.google/docs/customization-discovery/)。
- 先检查 `~/.gemini/config/skills.json` 是否已经引用来源。复制会产生独立路径，可能额外消耗定制内容预算。CLI 对 `copy` 检查直接声明的 `entries`、`include_only` 和 `exclude`，不展开 `inherits`。需要保持同一 realpath 并同步修改时，可用 `j-skills config:set installMethod symlink` 后再安装到空目标。已有副本不会自动转换。该设置持久生效，切回复制用 `j-skills config:set installMethod copy`。
- 项目安装省略 `--global`。未指定安装方式时，AGY 项目默认复制实际目录。指向工作区外的软链接可能不被发现，用 `agy` 的 `/skills` 检查实际加载路径。
- `j-skills list --global --json` 中的 `legacy: true` 表示旧目录 `~/.gemini/antigravity/skills/`。默认 `scan-agents` 也会提示，提示写入 stderr。普通卸载保留旧版。确认新安装来自独立来源并且已加载后，才使用 `j-skills uninstall <skill-name> --global --legacy-antigravity` 仅删除旧版。

## 工作流程

1. **创建 Skill** - 创建包含 `SKILL.md` 的目录
2. **链接本地** - `j-skills link`
3. **安装到环境** - `j-skills install <skill-name>`
4. **更新** - 软链接同步源码修改，重复安装会复用已有副本。需要刷新受管副本时，先核对作用域并备份本地修改，再卸载并重新安装

## 软链接优势

- 磁盘占用极低
- 支持热更新
- 修改本地文件立即生效

## 使用建议

### 给 LLM 的建议

当用户询问 j-skills 相关问题时：

1. **安装/卸载范围**：若用户未明确说「当前项目」或「全局」，先引导用户选择再执行：
   - **当前项目**：仅当前仓库生效，不加 `--global`
   - **全局**：对所有项目生效，加 `--global`
2. 使用 `--json` 选项获取结构化输出
3. 优先使用 `j-skills list --all` 查看完整状态
4. 安装前先用 `j-skills link --list --json` 检查已链接的 skills
5. 遇到问题时，让用户提供 `--json` 输出以便诊断

### 给开发者的建议

1. 开发阶段使用 `link` 命令实现热更新
2. 生产环境可以考虑复制而非软链接
3. 使用 `--json` 输出便于 CI/CD 集成

## 常见问题

**Q: skill 修改后不生效？**
A: 确保使用 `j-skills link` 链接的软链接，而不是直接复制。

**Q: 如何查看 skill 已安装到哪些环境？**
A: 使用 `j-skills list --all --json` 查看完整安装信息。

**Q: 支持哪些 agent？**
A: 运行 `j-skills list --help` 查看完整列表，或参考官方文档。
