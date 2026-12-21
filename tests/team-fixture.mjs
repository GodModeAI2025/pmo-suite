import { execFileSync, spawn } from 'node:child_process'
import { once } from 'node:events'
import { mkdtempSync, rmSync } from 'node:fs'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
export async function makeService(extra = {}) {
  const folder = mkdtempSync(join(tmpdir(), 'pmo-test-'))
  const env = { ...process.env, ...extra, PMO_DATA: folder, PORT: '0' }
  const cli = (...args) =>
    execFileSync(process.execPath, ['--no-warnings', 'server/team.mjs', ...args], {
      env,
      stdio: ['ignore', 'pipe', 'pipe'],
    })
      .toString()
      .trim()
  let proc
  const start = async () => {
    proc = spawn(process.execPath, ['--no-warnings', 'server/team.mjs', 'serve'], {
      env,
      stdio: ['ignore', 'pipe', 'pipe'],
    })
    const [line] = await Promise.race([
      once(proc.stdout, 'data'),
      once(proc, 'exit').then(() => {
        throw Error('Start des Testdienstes abgebrochen')
      }),
    ])
    return JSON.parse(line).listening
  }
  const stop = async () => {
    if (proc?.exitCode === null) {
      proc.kill('SIGTERM')
      await once(proc, 'exit')
    }
  }
  const close = async () => {
    await stop()
    rmSync(folder, { recursive: true, force: true })
  }
  try {
    const owner = JSON.parse(cli('init', '--demo'))
    const invite = (role, name = 'Testrolle') => JSON.parse(cli('invite', '--name', name, '--role', role))
    const url = await start()
    return { url, cli, owner, invite, start, stop, close, folder }
  } catch (e) {
    await close()
    throw e
  }
}
