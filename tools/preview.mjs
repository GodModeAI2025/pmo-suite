import { createServer } from 'node:http'
import { readFile } from 'node:fs/promises'
const app = createServer(async (req, res) => {
  const path = new URL(req.url, 'http://127.0.0.1/').pathname
  if (!['/', '/index.html', '/ms-auth.html'].includes(path)) {
    res.writeHead(404)
    res.end()
    return
  }
  try {
    const html = await readFile(new URL('..' + (path === '/' ? '/index.html' : path), import.meta.url))
    res.writeHead(200, {
      'Content-Type': 'text/html;charset=utf-8',
      'Cache-Control': 'no-store',
      'X-Content-Type-Options': 'nosniff',
      'Referrer-Policy': 'no-referrer',
      'X-Frame-Options': 'DENY',
    })
    res.end(html)
  } catch {
    res.writeHead(503)
    res.end('Bitte zuerst die HTML-Datei erstellen.')
  }
})
app.listen(Number(process.env.PORT || 4587), '127.0.0.1', () =>
  console.log('PMO Suite auf http://127.0.0.1:' + app.address().port + '/')
)
