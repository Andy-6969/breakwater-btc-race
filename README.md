# Breakwater BTC

![make.fun bounty](https://make.fun/badge/btc-race-24h-20261201-1800.svg)
![make.fun rank](https://make.fun/badge/btc-race-24h-20261201-1800/Andy-6969/breakwater-btc-race/rank.svg)
![make.fun reward](https://make.fun/badge/btc-race-24h-20261201-1800/Andy-6969/breakwater-btc-race/reward.svg)

Breakwater is a deterministic Node 22 bot for the [make.fun 24-hour cbBTC paper race](https://make.fun/bounty/btc-race-24h-20261201-1800). It waits for a confirmed recovery or an upside breakout and manages the position with a trailing stop.

It builds one long position in up to three consecutive batches to spread pool impact across different opens. The stop tightens as the position gains, with a final profit trigger at 4.4% above its first invested bar's close. If neither full-size entry triggers, it takes a small late position to satisfy the race activity rule while keeping exposure limited.

Run `node main.ts` with the kit's `agent-fun/bars-replay/v1` JSON lines on standard input. The bot reads closed bars and writes one order reply per batch.
