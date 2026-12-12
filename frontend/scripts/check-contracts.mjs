import { spawnSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const EXPECTED_OPENAPI_SHA256 =
  '1c1ee3ae2ffc61f0151450542e25693b1e395ff6402adf74653adbad1089c433'
const EXPECTED_BACKEND_SOURCE_COMMIT = 'c5e51fcc64c9a87a14b3cf1cbb0d2324045ca727'

const frontendRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const openapiPath = join(frontendRoot, 'contracts', 'openapi.json')
const committedTypesPath = join(frontendRoot, 'src', 'api', 'generated', 'openapi.ts')
const cliPath = join(
  frontendRoot,
  'node_modules',
  'openapi-typescript',
  'bin',
  'cli.js',
)
const temporaryDirectory = mkdtempSync(join(tmpdir(), 'edi-contracts-check-'))
const temporaryTypesPath = join(temporaryDirectory, 'openapi.ts')

const sha256 = (content) => createHash('sha256').update(content).digest('hex')

try {
  const openapiBytes = readFileSync(openapiPath)
  if (sha256(openapiBytes) !== EXPECTED_OPENAPI_SHA256) {
    throw new Error('Canonical OpenAPI hash differs from the reviewed contract')
  }

  const openapi = JSON.parse(openapiBytes.toString('utf8'))
  if (openapi['x-backend-source-commit'] !== EXPECTED_BACKEND_SOURCE_COMMIT) {
    throw new Error('Canonical OpenAPI backend provenance is invalid')
  }

  const generation = spawnSync(
    process.execPath,
    [cliPath, openapiPath, '--output', temporaryTypesPath],
    {
      cwd: frontendRoot,
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'pipe'],
    },
  )
  if (generation.status !== 0) {
    throw new Error(
      `openapi-typescript failed: ${generation.stderr.trim() || 'unknown error'}`,
    )
  }

  const committed = readFileSync(committedTypesPath)
  const generated = readFileSync(temporaryTypesPath)
  if (!committed.equals(generated)) {
    throw new Error(
      'Generated TypeScript contracts differ; run npm run contracts:generate',
    )
  }

  process.stdout.write(
    `Contracts are current (OpenAPI ${EXPECTED_OPENAPI_SHA256}, generated ${sha256(generated)}).\n`,
  )
} finally {
  rmSync(temporaryDirectory, { recursive: true, force: true })
}
