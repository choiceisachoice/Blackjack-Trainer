import { describe, it, expect } from 'vitest'
import { parseEcbRates, ratesFrom } from './fx-rates'

const XML = `<?xml version="1.0" encoding="UTF-8"?>
<gesmes:Envelope><Cube><Cube time='2026-12-01'>
<Cube currency='USD' rate='1.0500'/>
<Cube currency='JPY' rate='160.10'/>
<Cube currency='CHF' rate='0.9400'/>
<Cube currency='BAD' rate='x'/>
</Cube></Cube></gesmes:Envelope>`

describe('parseEcbRates', () => {
  it('reads every currency per euro, with the euro itself as 1', () => {
    expect(parseEcbRates(XML)).toEqual({ eur: 1, usd: 1.05, jpy: 160.1, chf: 0.94 })
  })

  it('gives only the euro for something that is not the ECB file', () => {
    expect(parseEcbRates('<html>maintenance</html>')).toEqual({ eur: 1 })
  })
})

describe('ratesFrom', () => {
  it('turns euro rates into rates from francs, leaving francs out', () => {
    const r = ratesFrom('chf', parseEcbRates(XML))!
    expect(Object.keys(r).sort()).toEqual(['eur', 'usd'])
    expect(r.usd).toBeCloseTo(1.05 / 0.94, 10)
    expect(r.eur).toBeCloseTo(1 / 0.94, 10)
    // 69 CHF in dollars at these rates
    expect(Math.round(6900 * r.usd)).toBe(7707)
  })

  it('is null when the base is not covered', () => {
    expect(ratesFrom('chf', { eur: 1 })).toBeNull()
    expect(ratesFrom('xyz', parseEcbRates(XML))).toBeNull()
  })
})
