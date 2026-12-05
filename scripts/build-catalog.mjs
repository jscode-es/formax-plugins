// Rebuilds catalog.json from plugins/*: one entry per plugin folder, with every file's size and
// SHA-256 (ForMax checks them before installing). Run after changing a plugin:
//   node scripts/build-catalog.mjs
import { createHash } from 'node:crypto'
import { readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs'
import path from 'node:path'

const REPO_RAW = 'https://raw.githubusercontent.com/jscode-es/formax-plugins/main'
const root = path.resolve(path.dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1')), '..')
const pluginsDir = path.join(root, 'plugins')

function filesOf(dir, base = '') {
  return readdirSync(path.join(dir, base), { withFileTypes: true }).flatMap((d) =>
    d.isDirectory() ? filesOf(dir, path.posix.join(base, d.name)) : [path.posix.join(base, d.name)],
  )
}

const plugins = readdirSync(pluginsDir, { withFileTypes: true })
  .filter((d) => d.isDirectory())
  .map((d) => {
    const dir = path.join(pluginsDir, d.name)
    const manifest = JSON.parse(readFileSync(path.join(dir, 'plugin.json'), 'utf8'))
    if (manifest.id !== d.name) throw new Error(`folder ${d.name} must be named like its id (${manifest.id})`)
    const files = filesOf(dir)
      .sort()
      .map((rel) => {
        const bytes = readFileSync(path.join(dir, rel))
        return {
          path: rel,
          url: `${REPO_RAW}/plugins/${d.name}/${rel}`,
          sha256: createHash('sha256').update(bytes).digest('hex'),
          size: statSync(path.join(dir, rel)).size,
        }
      })
    const { id, name, version, description, author, permissions = [] } = manifest
    return { id, name, version, ...(description ? { description } : {}), ...(author ? { author } : {}), permissions, files }
  })

writeFileSync(path.join(root, 'catalog.json'), `${JSON.stringify({ version: 1, plugins }, null, 2)}\n`)
console.log(`catalog.json: ${plugins.length} plugin(s)`)
