import { writeFileSync, readdirSync, rmSync, mkdirSync, copyFileSync, readFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const source = resolve(process.argv[2])
const target = fileURLToPath(new URL('../orbit/', import.meta.url))
const files = new Set()
function collect(dir = '') {
  for (const entry of readdirSync(join(source, dir), {withFileTypes:true})) {
    if (entry.name.startsWith('.')) continue
    const path = join(dir, entry.name)
    if (entry.isDirectory()) {
      if (dir || ['controls','web','licenses'].includes(path)) collect(path)
    } else if (entry.isFile() && (path === 'web/zen/license.md' || /\.(?:html|css|js|mjs|svg|txt|woff2?|png|webp|jpeg|jpg|mp3|ico|pdf|avif|mp4|json)$/i.test(path))) {
      files.add(path)
    }
  }
}
collect()
for (const file of ['index.html','web/index.html','controls/index.html','switch.js','switch.css']) {
  if (!files.has(file)) throw Error('Missing ' + file)
}
const manifest = new URL('./orbit-files.json', import.meta.url)
for (const path of JSON.parse(readFileSync(manifest))) {
  if (!files.has(path)) rmSync(join(target,path), {force:true})
}
for (const path of files) {
  mkdirSync(dirname(join(target,path)), {recursive:true})
  copyFileSync(join(source,path), join(target,path))
}
writeFileSync(manifest, JSON.stringify([...files].sort(),null,2)+'\n')
