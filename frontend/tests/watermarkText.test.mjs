import assert from 'node:assert/strict'
import { formatWatermarkText } from '../src/utils/watermarkText.mjs'

assert.equal(formatWatermarkText('', new Date(2026, 4, 7, 20, 7, 59)), '')
assert.equal(formatWatermarkText('PC', new Date(2026, 4, 7, 20, 7, 59)), 'PC 2026-05-07 20:07')

