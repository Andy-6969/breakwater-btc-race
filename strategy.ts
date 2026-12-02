export type Settings = {
  washout: number
  recovery: number
  launch: number
  slope: number
  anchor: number
  sustain: number
  washoutLookback: number
  troughAge: number
  hardStop: number
  trail: number
  tighten: number
  arm: number
  bank: number
  slices: number
  trips: number
  reserveMinute: number
}

export const settings: Settings = {
  washout: 4.2,
  recovery: 0.65,
  launch: 0.95,
  slope: 0.30,
  anchor: 0.65,
  sustain: 0.175,
  washoutLookback: 300,
  troughAge: 4,
  hardStop: 1.20,
  trail: 1.45,
  tighten: 0.85,
  arm: 1.40,
  bank: 4.40,
  slices: 3,
  trips: 1,
  reserveMinute: 1360,
}

const gain = (current: number, reference: number) => 100 * (current / reference - 1)

export type Signal = {
  close: number
  drawdowns: Readonly<Record<number, number>>
  bounce: number
  troughAge: number
  trend: number
  impulse: number
  sessionGain: number
  slowRise: number
  reversal: boolean
  breakout: boolean
}

export class Market {
  private closes: number[] = []
  private fast = 0
  private slow = 0
  private slowHistory: number[] = []
  private readonly drawdownLookbacks: readonly number[]

  constructor(drawdownLookbacks: readonly number[] = [settings.washoutLookback]) {
    this.drawdownLookbacks = drawdownLookbacks
  }

  observe(close: number): Signal {
    const prices = this.closes
    const end = prices.length
    const previous = prices.at(-1) ?? close
    const shortHigh = Math.max(previous, ...prices.slice(-12))
    const breakoutHigh = Math.max(previous, ...prices.slice(-36))
    const base = Math.min(close, ...prices.slice(-110))
    const bottomRange = [...prices.slice(-90), close]
    const trough = Math.min(...bottomRange)
    const troughAge = bottomRange.length - 1 - bottomRange.lastIndexOf(trough)
    const drawdowns: Record<number, number> = {}
    for (const lookback of this.drawdownLookbacks) {
      const ceiling = Math.max(close, ...prices.slice(-lookback))
      drawdowns[lookback] = -gain(trough, ceiling)
    }
    this.fast = end === 0 ? close : this.fast + (close - this.fast) * 2 / 25
    this.slow = end === 0 ? close : this.slow + (close - this.slow) * 2 / 97
    const slowThen = this.slowHistory.at(-40) ?? this.slow
    this.slowHistory.push(this.slow)
    prices.push(close)
    return {
      close,
      drawdowns,
      bounce: gain(close, trough),
      troughAge,
      trend: gain(this.fast, this.slow),
      impulse: gain(close, base),
      sessionGain: gain(close, prices[0]),
      slowRise: gain(this.slow, slowThen),
      reversal: end >= 35 && close > shortHigh && close > this.fast,
      breakout: end >= 45 && close > breakoutHigh && gain(close, prices.at(-11)!) >= 0.09,
    }
  }
}

export type Decision = { side: 'buy'; cashBps: number } | { side: 'sell' }

export class Strategy {
  private pendingSlices = 0
  private entry = 0
  private peak = 0
  private completed = 0
  private lastExit = -Infinity
  private exiting = false
  private readonly config: Settings

  constructor(config: Settings = settings) {
    this.config = config
  }

  decide(signal: Signal, minute: number, invested: boolean): Decision | undefined {
    const c = this.config
    if (invested) {
      if (this.entry === 0) this.entry = signal.close
      this.peak = Math.max(this.peak, signal.close)
      const profit = gain(signal.close, this.entry)
      const peakGain = gain(this.peak, this.entry)
      const trail = peakGain >= c.arm ? c.tighten : c.trail
      if (this.exiting || profit <= -c.hardStop || gain(signal.close, this.peak) <= -trail || profit >= c.bank) {
        this.exiting = true
        this.pendingSlices = 0
        return { side: 'sell' }
      }
    } else if (this.entry !== 0) {
      this.completed++
      this.lastExit = minute
      this.entry = 0
      this.peak = 0
      this.exiting = false
    }

    if (this.pendingSlices > 0) {
      const cashBps = Math.floor(10_000 / this.pendingSlices)
      this.pendingSlices--
      return { side: 'buy', cashBps }
    }
    if (invested || this.completed >= c.trips || minute - this.lastExit < 75) return

    const reversal = signal.reversal && signal.drawdowns[c.washoutLookback] >= c.washout
      && signal.bounce >= c.recovery && signal.troughAge >= c.troughAge
    const breakout = signal.breakout && signal.impulse >= c.launch && signal.trend >= c.slope
      && signal.sessionGain >= c.anchor && signal.slowRise >= c.sustain
    if (reversal || breakout) {
      this.pendingSlices = c.slices - 1
      return { side: 'buy', cashBps: Math.floor(10_000 / c.slices) }
    }
    if (this.completed === 0 && minute >= c.reserveMinute) {
      // Preserve race eligibility when neither full-size signal appears.
      return { side: 'buy', cashBps: 125 }
    }
  }
}
