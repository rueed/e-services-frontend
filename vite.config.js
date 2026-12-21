import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'
import tailwindcss from '@tailwindcss/vite'
import { execFileSync } from 'node:child_process'
import { randomBytes } from 'node:crypto'
import { mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

function localhostCertificate() {
  const dotnet = args => execFileSync('dotnet', ['dev-certs', 'https', ...args], {
    windowsHide: true,
    stdio: 'ignore',
  })
  try {
    dotnet(['--check', '--trust'])
  } catch {
    throw new Error('A trusted ASP.NET development certificate is required. Run "dotnet dev-certs https --trust" and restart Vite.')
  }

  // Keep the private key outside the project and remove the encrypted export immediately.
  const directory = mkdtempSync(join(tmpdir(), 'eservices-vite-'))
  const file = join(directory, 'localhost.pfx')
  const passphrase = randomBytes(32).toString('hex')
  try {
    dotnet(['--export-path', file, '--password', passphrase])
    return { pfx: readFileSync(file), passphrase }
  } finally {
    rmSync(directory, { recursive: true, force: true })
  }
}

// https://vite.dev/config/
export default defineConfig(({ command, mode, isPreview }) => ({
  plugins: [react(), tailwindcss()],
  server: command === 'serve' && !isPreview && mode !== 'test'
    ? { host: 'localhost', port: 5173, strictPort: true, https: localhostCertificate() }
    : {},
}))
