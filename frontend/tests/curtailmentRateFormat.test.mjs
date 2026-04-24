import assert from 'node:assert/strict'
import { formatCurtailmentRateForCompare } from '../src/utils/curtailmentRateFormat.mjs'

{
  assert.equal(formatCurtailmentRateForCompare(null), null)
  assert.equal(formatCurtailmentRateForCompare(undefined), null)
  assert.equal(formatCurtailmentRateForCompare(''), null)
  assert.equal(formatCurtailmentRateForCompare('  '), null)
}

{
  assert.equal(formatCurtailmentRateForCompare('前20年限电10%，后0年限电0%'), 10)
  assert.equal(formatCurtailmentRateForCompare('前20年限电10%,后0年限电0%'), 10)
  assert.equal(formatCurtailmentRateForCompare(' 前20年 限电10% ， 后0年 限电0% '), 10)
}

{
  assert.equal(formatCurtailmentRateForCompare('前15年限电8%，后5年限电3%'), '8%(前15年)，3%(后5年)')
  assert.equal(formatCurtailmentRateForCompare('前15年限电8%,后5年限电3%'), '8%(前15年)，3%(后5年)')
  assert.equal(formatCurtailmentRateForCompare('前15年限电8，后5年限电3'), '8%(前15年)，3%(后5年)')
}

{
  assert.equal(formatCurtailmentRateForCompare('10%'), 10)
  assert.equal(formatCurtailmentRateForCompare('10'), 10)
  assert.equal(formatCurtailmentRateForCompare(10), 10)
  assert.equal(formatCurtailmentRateForCompare(0.1), 10)
}

