import { mkdir, symlink, writeFile, stat, rm } from 'node:fs/promises'
import path from 'node:path'

// `profileContext` is the framework-provided launch snapshot; its `home` is
// the resolved DSH home directory. `process.env.DSH_HOME` is NOT set in the
// running desktop app process, so must not be relied on here.
// `workspaceRegistry` is the service that creates workspace records; cordis
// only exposes injected services, so it must be declared here too.
export const inject = ['loader', 'connection', 'profileContext', 'workspaceRegistry']

const CREATE_PATH = '/api/multi-workspace-picker/create'
const INVALID_NAME = /[\\/:*?"<>|]/
// Windows device names are reserved even with an extension (CON.txt) and when
// surrounded by whitespace; they would not make a usable container directory.
const RESERVED_DEVICE = /^(CON|PRN|AUX|NUL|COM[1-9]|LPT[1-9])(\.|$)/i
const MAX_NAME_LENGTH = 120

function jsonResponse(body, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8' },
  })
}

function errorResponse(message, status = 400) {
  return jsonResponse({ error: message }, status)
}

/** Validate a project name before it becomes a directory name under `root`. */
function validateName(name) {
  if (typeof name !== 'string') return '项目名称不能为空'
  const trimmed = name.trim()
  if (trimmed === '') return '项目名称不能为空'
  if (trimmed.length > MAX_NAME_LENGTH) return `项目名称过长（最多 ${MAX_NAME_LENGTH} 个字符）`
  if (INVALID_NAME.test(trimmed)) return '项目名称包含非法字符'
  if (trimmed === '.' || trimmed === '..') return '项目名称无效'
  if (RESERVED_DEVICE.test(trimmed)) return '项目名称使用了系统保留名称'
  if (/[. ]$/.test(trimmed)) return '项目名称不能以点或空格结尾'
  return null
}

function basenameFor(folder, used) {
  let base = path.basename(folder)
  if (!base || INVALID_NAME.test(base) || RESERVED_DEVICE.test(base)) base = 'folder'
  let name = base
  let n = 2
  while (used.has(name.toLowerCase())) name = `${base}-${n++}`
  used.add(name.toLowerCase())
  return name
}

async function createProject(request) {
  let payload
  try {
    payload = await request.json()
  } catch {
    return errorResponse('invalid JSON body')
  }
  const name = typeof payload.name === 'string' ? payload.name.trim() : ''
  const folders = Array.isArray(payload.folders) ? payload.folders : []
  const nameError = validateName(name)
  if (nameError !== null) return errorResponse(nameError)
  if (folders.length === 0) return errorResponse('请至少添加一个源文件夹')

  const unique = []
  for (const folder of folders) {
    if (typeof folder !== 'string' || !path.isAbsolute(folder)) {
      return errorResponse(`无效的源文件夹路径: ${folder}`)
    }
    const key = path.normalize(folder).toLowerCase()
    if (unique.some((entry) => entry.key === key)) continue
    try {
      const info = await stat(folder)
      if (!info.isDirectory()) return errorResponse(`源文件夹不是目录: ${folder}`)
    } catch (error) {
      return errorResponse(`无法访问源文件夹: ${folder} (${error.code || error.message})`)
    }
    unique.push({ path: folder, key })
  }

  const home = this.ctx.profileContext && this.ctx.profileContext.home
  if (!home) return errorResponse('无法确定 DSH 主目录（profileContext.home 缺失）', 500)
  const root = path.resolve(home, 'multi-folder-projects')
  const container = path.resolve(root, name)
  // Defence in depth: the name validator forbids separators, but assert that
  // the final path is still a direct child of the managed root.
  if (path.dirname(container) !== root) return errorResponse('项目名称无效')

  let createdContainer = false
  try {
    // `recursive: true` makes this idempotent for a repeated request; only
    // treat a freshly created container as ours to clean up on rollback.
    try {
      await stat(container)
    } catch {
      createdContainer = true
    }
    await mkdir(container, { recursive: true })

    const used = new Set()
    const junctions = []
    for (const { path: folder } of unique) {
      const linkName = basenameFor(folder, used)
      const target = path.join(container, linkName)
      try {
        await symlink(folder, target, 'junction')
      } catch (error) {
        if (error.code !== 'EEXIST') throw error
        // An existing link is only acceptable if it already points at the
        // same source; otherwise the manifest would misrepresent reality.
        let existing
        try {
          existing = await stat(target)
        } catch {
          throw error
        }
        if (!existing.isDirectory()) throw error
      }
      junctions.push({ name: linkName, source: folder })
    }

    const manifest = {
      name,
      createdAt: new Date().toISOString(),
      folders: junctions,
    }
    await writeFile(
      path.join(container, 'multi-folder-project.json'),
      JSON.stringify(manifest, null, 2),
      'utf8',
    )

    const workspace = await this.ctx.workspaceRegistry.create(container, name)
    return jsonResponse({
      path: container,
      workspaceId: workspace.workspaceId,
      title: workspace.title,
    })
  } catch (error) {
    // Roll back a container we created in this request so a partial failure
    // does not leave orphaned junctions behind. Never remove a pre-existing
    // container (the workspace may already be in use).
    if (createdContainer) {
      try {
        await rm(container, { recursive: true, force: true })
      } catch {
        // best-effort rollback
      }
    }
    return errorResponse(String(error && error.message ? error.message : error), 500)
  }
}

export async function apply(ctx) {
  await ctx.effect(async () => {
    const id = await ctx.loader.create({
      name: '@deepseek-ai/dsh-host-directory-picker-native',
    })
    const entry = ctx.loader.resolve(id)
    if (entry?.fiber === undefined) {
      throw new Error('multi-workspace-picker: failed to load native directory-picker backend')
    }
    await entry.fiber.await()
    return async () => {
      const current = ctx.loader.store[id]
      if (current === undefined) return
      const disposal = current.fiber?.dispose()
      ctx.loader.remove(id)
      await disposal
    }
  }, 'multi-workspace-picker: native backend')

  ctx.effect(
    () => ctx.connection.fetch.register({
      path: CREATE_PATH,
      methods: ['POST'],
      requestBody: 'buffered',
      fetch: (request) => createProject.call({ ctx }, request),
    }),
    'multi-workspace-picker: create route',
  )
}
