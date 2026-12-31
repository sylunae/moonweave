import { useState } from 'react'
import { useI18n } from '@/app/i18n'
import { resultCopy as copy, timingLabels } from '@/config/app'
import { binMs, timingLimit, type PlayResult } from './result'
import { accuracyFromUnits } from './scoring'

function clock(ms: number) {
  const seconds = Math.floor(ms / 1000)
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`
}

function AccuracyChart({ run }: { run: PlayResult }) {
  const { text } = useI18n()
  const { segments, step, duration } = run
  const rates = segments.map(s => s.count ? accuracyFromUnits(s.units, s.count) : null)
  const [selected, select] = useState(() => rates.reduce<number>((lowest, rate, i) =>
    (rate ?? Infinity) < (rates[lowest] ?? Infinity) ? i : lowest, 0))
  const rate = rates[selected]
  const label = text(copy.accuracy.zh, copy.accuracy.en)
  const range = `${clock(selected * step)}–${clock(Math.min(duration, (selected + 1) * step))}`
  const value = rate === null ? text(copy.rest.zh, copy.rest.en) : `${rate.toFixed(2)}% · ${segments[selected].misses} MISS`
  const x = (i: number) => (i + .5) * 400 / rates.length
  const path = rates.map((v, i) => v === null ? '' : `${rates[i - 1] == null ? 'M' : 'L'}${x(i)} ${100 - v}`).join(' ')
  return <section className="result-plot">
    <h3>{label}<span>{range}</span></h3>
    <div className="result-timeline">
      <div className="result-scale"><span>100%</span><span>50%</span><span>0%</span></div>
      <div className="result-line" onPointerMove={event => {
        const box = event.currentTarget.getBoundingClientRect()
        select(Math.max(0, Math.min(rates.length - 1, Math.floor((event.clientX - box.left) / box.width * rates.length))))
      }}>
        <svg viewBox="0 0 400 100" preserveAspectRatio="none" aria-hidden="true">
          <path d="M0 0H400 M0 50H400 M0 100H400" stroke="var(--line)" />
          <path d={path} stroke="currentColor" strokeWidth="2" vectorEffect="non-scaling-stroke" fill="none" />
        </svg>
        {rates.map((v, i) => v !== null && <i key={i} data-miss={segments[i].misses > 0} style={{ left: `${x(i) / 4}%`, top: `${100 - v}%` }} />)}
        <b style={{ left: `${x(selected) / 4}%` }} />
        <input type="range" aria-label={label} min={0} max={rates.length - 1} value={selected}
          aria-valuetext={`${range} · ${value}`} onChange={event => select(event.currentTarget.valueAsNumber)} />
      </div>
    </div>
    <div className="result-axis"><span>0:00</span><strong>{value}</strong><span>{clock(duration)}</span></div>
  </section>
}

export function ResultCharts({ run }: { run: PlayResult }) {
  const { text } = useI18n()
  const peak = Math.max(1, ...run.bins)
  const deviation = Math.sqrt(run.squaredDeviation / (run.samples || 1))
  return <>
    <div className="result-judgments">
      {Object.entries(run.counts).map(([key, count]) => <div key={key}><span>{key.toUpperCase()}</span><b>{count}</b></div>)}
      <div><span>MAX COMBO</span><b>{run.maxCombo}</b></div>
    </div>
    <div className="result-charts">
      <AccuracyChart run={run} />
      <section className="result-plot">
        <h3>{text(copy.timing.zh, copy.timing.en)}
          <span><b className="result-fast">{timingLabels.Early} {run.fast}</b> <b className="result-slow">{timingLabels.Late} {run.slow}</b></span>
        </h3>
        <div className="result-bars">
          {run.bins.map((count, i) => {
            const ms = i * binMs - timingLimit
            return <i key={ms} className={ms < 0 ? 'result-fast' : ms > 0 ? 'result-slow' : undefined}
              title={`${ms} ms · ${count}`} style={{ height: `${100 * count / peak}%` }} />
          })}
        </div>
        <div className="result-axis"><span>−{timingLimit}</span><strong>{run.samples
          ? `${text(copy.average.zh, copy.average.en)} ${run.mean.toFixed(1)} ms · σ ${deviation.toFixed(1)}`
          : text(copy.empty.zh, copy.empty.en)}</strong><span>+{timingLimit}</span></div>
      </section>
    </div>
  </>
}
