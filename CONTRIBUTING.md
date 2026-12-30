# Contributing to `ohos-capacitor`

Thank you for contributing to `ohos-capacitor`!

## Commit Message Convention (Conventional Commits)

All commits MUST follow the [Conventional Commits](https://www.conventionalcommits.org/) specification:

```text
<type>(<scope>): <subject>

[optional body]
[optional footer]
```

### Allowed Types

- `feat`: A new feature or capability
- `fix`: A bug fix
- `docs`: Documentation-only changes
- `refactor`: Code restructuring without behavior changes
- `perf`: Performance improvements
- `test`: Adding or updating tests
- `build`: Build system, toolchain (`hvigor`, `ohpm`, `pnpm`), or dependency changes
- `ci`: CI/CD configuration changes
- `chore`: Maintenance tasks that do not modify src/test files

### Common Scopes

`repo`, `types`, `runtime`, `bridge`, `server`, `cli`, `autolink`, `templates`, `plugins`, `app`, `docs`, `ci`

### Dual-Remote Language Policy (GitHub vs GitCode / AtomGit)

- **GitHub (`main` branch)**: **English** Conventional Commits
  - Example: `feat(runtime): implement WebSchemeHandler local asset server with Range support`
  - Example: `docs(architecture): document Capacitor 8 bridge security contract`
- **GitCode / AtomGit (`gitcode` branch)**: **Chinese (简体中文)** Conventional Commits
  - Example: `feat(runtime): 基于 WebSchemeHandler 实现支持 Range 的本地资源服务`
  - Example: `docs(architecture): 补充 Capacitor 8 原生桥安全契约文档`

To sync the current verified `main` snapshot to the `gitcode` mirror branch with a Chinese Conventional Commit message:

```bash
pnpm run gitcode:commit -- "feat(runtime): 实现核心运行时桥接层"
```

## Code Quality & Review Gate

Before merging any change, verify:
1. `pnpm run check` passes (`typecheck` + `build` + `test`).
2. All items in [`REVIEW_CHECKLIST.md`](./REVIEW_CHECKLIST.md) are satisfied.
3. No C++/OpenSSL native dependencies or local signing credentials are introduced.
