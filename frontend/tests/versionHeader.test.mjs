import assert from 'node:assert/strict'
import { formatUploadedAt } from '../src/utils/versionHeader.mjs'

{
  assert.equal(formatUploadedAt(null), '-')
}

{
  assert.equal(formatUploadedAt(''), '-')
}

{
  assert.equal(formatUploadedAt('2026-03-19T06:07:00'), '2026-03-19 06:07')
}

