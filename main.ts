import { createInterface } from 'node:readline'
import { Market, Strategy } from './strategy.ts'

type Batch = {
  type: 'batch'
  seq: number
  bars: Array<{ symbol: string; c: string }>
  account: {
    cash_quote_units: string
    positions: Array<{ symbol: string; qty: string }>
  }
}

type Order = { symbol: string; client_id: string; max_slippage_bps: number } & (
  { side: 'buy'; notional_quote_units: string } | { side: 'sell'; qty: string }
)

const symbol = 'CBBTC'
const market = new Market()
const strategy = new Strategy()
const input = createInterface({ input: process.stdin, crlfDelay: Infinity })

for await (const line of input) {
  const message: Batch | { type: 'hello' | 'done' } = JSON.parse(line)
  if (message.type === 'done') break
  if (message.type !== 'batch') continue
  const orders: Order[] = []
  const bar = message.bars.find(item => item.symbol === symbol)
  if (bar) {
    const signal = market.observe(Number(bar.c))
    const position = message.account.positions.find(item => item.symbol === symbol)
    const quantity = BigInt(position?.qty ?? '0')
    const decision = strategy.decide(signal, message.seq, quantity > 0n)
    const common = { symbol, client_id: `turn-${message.seq}`, max_slippage_bps: 400 }
    if (decision?.side === 'buy') {
      const amount = BigInt(message.account.cash_quote_units) * BigInt(decision.cashBps) / 10_000n
      if (amount >= 1_000_000n) {
        orders.push({ ...common, side: 'buy', notional_quote_units: amount.toString() })
      }
    } else if (decision?.side === 'sell') {
      orders.push({ ...common, side: 'sell', qty: quantity.toString() })
    }
  }
  process.stdout.write(JSON.stringify({ type: 'reply', seq: message.seq, orders }) + '\n')
}
