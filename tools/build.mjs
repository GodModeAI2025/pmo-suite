import { build, transform } from 'esbuild'
import { tools } from '../src/tools.js'
import { createHash } from 'node:crypto'
import { readFile, writeFile, readdir } from 'node:fs/promises'
import * as icons from '../node_modules/lucide/dist/esm/lucide.mjs'
const load = (f) => readFile(new URL('../' + f, import.meta.url), 'utf8')
const check = process.argv.includes('--check'),
  pkg = JSON.parse(await load('package.json'))
const html = (s) =>
  String(s).replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;')
const emit = async (path, data) => {
  if (check) {
    if ((await load(path)) !== data) throw new Error('Nicht aktuell: ' + path)
  } else await writeFile(new URL('../' + path, import.meta.url), data)
}
const font = (
  await readFile(
    new URL('../node_modules/@fontsource-variable/inter/files/inter-latin-wght-normal.woff2', import.meta.url)
  )
).toString('base64')
const icon = 'data:image/svg+xml;base64,' + Buffer.from(await load('src/brand.svg')).toString('base64')
const github = JSON.parse(await load('node_modules/@primer/octicons/build/data.json'))['mark-github']
  .heights[16].path
const inputs = await Promise.all(
  (await readdir('src'))
    .filter((f) => f.endsWith('.js'))
    .sort()
    .map((f) => load('src/' + f))
)
const names = [...new Set(inputs.join('\n').match(/\b[A-Z][A-Za-z0-9]*\b/g))]
  .filter((k) => Array.isArray(icons[k]))
  .sort()
const symbols =
  names
    .map(
      (name) =>
        '<symbol id="i-' +
        name +
        '" viewBox="0 0 24 24">' +
        icons[name]
          .map(
            ([tag, attr]) =>
              '<' +
              tag +
              ' ' +
              Object.entries(attr)
                .filter(([k]) => k !== 'key')
                .map(([k, v]) => k + '="' + html(v) + '"')
                .join(' ') +
              '/>'
          )
          .join('') +
        '</symbol>'
    )
    .join('') +
  '<symbol id="i-Github" viewBox="0 0 16 16" stroke="none" fill="currentColor">' +
  github +
  '</symbol>'
const refs = [
  ['lucide', 'Lucide · ISC und MIT', 'https://lucide.dev/'],
  ['@primer/octicons', 'Octicons · MIT', 'https://github.com/primer/octicons'],
  ['@fontsource-variable/inter', 'Inter · SIL Open Font License 1.1', 'https://github.com/rsms/inter'],
  ['fflate', 'fflate · MIT', 'https://github.com/101arrowz/fflate'],
  ['age-encryption', 'age-encryption · BSD-3-Clause', 'https://github.com/FiloSottile/typage'],
  ['@noble/ciphers', 'noble-ciphers · MIT', 'https://github.com/paulmillr/noble-ciphers'],
  ['@noble/hashes', 'noble-hashes · MIT', 'https://github.com/paulmillr/noble-hashes'],
  ['@noble/curves', 'noble-curves · MIT', 'https://github.com/paulmillr/noble-curves'],
  ['@noble/post-quantum', 'noble-post-quantum · MIT', 'https://github.com/paulmillr/noble-post-quantum'],
  ['@scure/base', 'scure-base · MIT', 'https://github.com/paulmillr/scure-base'],
  ['postal-mime', 'PostalMime · MIT-0', 'https://github.com/postalsys/postal-mime'],
  [
    'ical.js',
    'ical.js · MPL 2.0, unveränderter Quelltext im npm-Archiv',
    'https://registry.npmjs.org/ical.js/-/ical.js-2.2.1.tgz',
  ],
  [
    '@azure/msal-browser',
    'Microsoft Authentication Library · MIT',
    'https://github.com/AzureAD/microsoft-authentication-library-for-js',
  ],
  [
    '@azure/msal-common',
    'MSAL Common · MIT',
    'https://github.com/AzureAD/microsoft-authentication-library-for-js',
  ],
  [
    'legal/Peilin-Wu.txt',
    'Apple Design Skill · Gestaltungshilfe · MIT',
    'https://github.com/dickwu/apple-design-skill/tree/eb3fb3a0dccdd957c53a48a28c258cd9163d942b',
  ],
  [
    'legal/Emil-Kowalski.txt',
    'Apple Design · Gestaltungshilfe · MIT',
    'https://github.com/emilkowalski/skills/tree/82d613b20ae1ef6e8c1951232d8f8edabf784f95/skills/apple-design',
  ],
]
const intro =
  'Die PMO Suite ist eine eigenständige Umsetzung. Die Funktionsübersicht von InLoox für Projektbüros diente der Orientierung. Modelle, Demodaten, Layouts und Anwendungscode wurden für dieses Projekt erstellt. Alle Personen und Projekte im Beispielbereich sind frei erfunden.'
let notices = '<p>' + intro + '</p>',
  md = '# Quellen und Lizenzen\n\n' + intro + '\n\n'
for (const [id, title, url] of refs) {
  const dir = 'node_modules/' + id + '/'
  const text = (
    await load(id.startsWith('legal/') ? id : dir + (id === 'postal-mime' ? 'LICENSE.txt' : 'LICENSE'))
  )
    .replaceAll('\r\n', '\n')
    .trim()
  const label =
    title + (id.startsWith('legal/') ? '' : ' · ' + JSON.parse(await load(dir + 'package.json')).version)
  notices +=
    '<details><summary>' +
    html(label) +
    '</summary><a href="' +
    html(url) +
    '" target="_blank" rel="noopener noreferrer">Quelle öffnen</a><pre>' +
    html(text) +
    '</pre></details>'
  md += '## [' + label + '](' + url + ')\n\n~~~text\n' + text + '\n~~~\n\n'
}
const links = [
  ['PMO-Funktionsübersicht', 'https://try.inloox.com/pmos/'],
  ['WebMCP', 'https://developer.chrome.com/docs/ai/webmcp/imperative-api'],
  ['Microsoft Graph', 'https://learn.microsoft.com/graph/overview'],
  ['iCalendar', 'https://www.rfc-editor.org/rfc/rfc5545'],
  ['OData', 'https://www.odata.org/documentation/'],
]
for (const [label, url] of links) {
  notices += '<p><a href="' + url + '" rel="noopener noreferrer" target="_blank">' + label + '</a></p>'
  md += '- [' + label + '](' + url + ')\n'
}
await emit('THIRD_PARTY_NOTICES.md', md)
const hash = (v) => "'sha256-" + createHash('sha256').update(v).digest('base64') + "'"
async function js(name) {
  const result = await build({
    entryPoints: ['src/' + name + '.js'],
    bundle: true,
    format: 'iife',
    ...(name === 'import-worker' ? { globalName: 'decodeTools' } : {}),
    minify: true,
    target: ['es2022', 'safari16.4'],
    charset: 'utf8',
    write: false,
    legalComments: 'none',
    define: {
      __VERSION__: JSON.stringify(pkg.version),
      __PROJECT_URL__: JSON.stringify(pkg.repository?.url || ''),
      __BRAND__: JSON.stringify(icon),
    },
  })
  return result.outputFiles[0].text.replace(/<\/script/gi, '<\\/script')
}
const workerCode = await js('import-worker')
// Keep one closed, named decoder function for either a worker or a local file window.
const script =
    '(()=>{function __IMPORT_WORKER__(){' +
    workerCode +
    ';return decodeTools.decodeFile}\n' +
    (await js('app')) +
    '})();',
  bridge = await js('auth')
const style = (
  await transform((await load('src/style.css')).replace('%%INTER%%', font), {
    loader: 'css',
    minify: true,
    charset: 'utf8',
  })
).code
const parts = {
  SCRIPT: script,
  STYLE: style,
  ICON: icon,
  ICONS: symbols,
  NOTICES: notices,
  HASH: hash(script),
}
const page = (await load('src/page.html')).replace(/%%([A-Z]+)%%/g, (_, name) => parts[name])
await emit('index.html', page)
await emit(
  'docs/webmcp-tools.json',
  JSON.stringify(
    tools.map(({ name, title, description, inputSchema, table }) => ({
      name,
      title,
      description,
      inputSchema,
      readOnly: !table,
    })),
    null,
    2
  ) + '\n'
)
await emit(
  'ms-auth.html',
  `<!doctype html><html lang="de"><head><meta charset="utf-8"><meta name="referrer" content="no-referrer"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src ${hash(bridge)}; base-uri 'none'; form-action 'none'"><title>PMO Suite · Anmeldung</title></head><body><p>Die Anmeldung wird an die PMO Suite zurückgegeben.</p><script>${bridge}</script></body></html>\n`
)
console.log(
  'PMO Suite',
  pkg.version,
  Buffer.byteLength(page),
  'Byte',
  createHash('sha256').update(page).digest('hex')
)
