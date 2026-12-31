import { useEffect, useImperativeHandle, useRef, useState, type Ref } from 'react'
import { createPortal } from 'react-dom'
import { useI18n } from '@/app/i18n'
import { playHudLabels, redZoneCopy, timingLabels } from '@/config/app'
import { ParticleSprite, redSprite, type useParticleAppearance } from '../appearance/ParticleSprite'
import { MAX_SCORE, type Judgment } from './scoring'

const LANES = [0, 1, 2, 3] as const

type FeedbackResult = Judgment | 'Red'
type FeedbackSprite = 'tap' | 'red' | null
type FeedbackTiming = 'Early' | 'Late'
type PlaytestFeedback = {
  id: number
  lane: number
  result: FeedbackResult
  sprite: FeedbackSprite
  timing?: FeedbackTiming
}

export interface PlaytestHudHandle {
  reset(): void
  show(effect: Omit<PlaytestFeedback, 'id'>, score: number, accuracy: number, combo: number): void
}

// Keep score changes, judgments and expiration timers local. The stage, media,
// input handlers and dialogs do not need to reconcile for every hit.
export function PlaytestHud({ ref, track, laneX, centeredJudgment, useAtlas, holdSprites, holdSpriteSrc, finishHoldSprite, tapSpriteSrc, particleAppearance, reduceMotion }: {
  ref: Ref<PlaytestHudHandle>
  track: HTMLDivElement | null
  laneX(lane: number): number
  centeredJudgment: boolean
  useAtlas: boolean
  holdSprites: ReadonlyMap<number, 'active' | 'finishing'>
  holdSpriteSrc: string
  finishHoldSprite(lane: number): void
  tapSpriteSrc: string
  particleAppearance: ReturnType<typeof useParticleAppearance>
  reduceMotion: boolean
}) {
  const { text } = useI18n()
  const tapEffectDuration = particleAppearance?.tap.duration ?? 400
  const feedbackIdRef = useRef(0)
  const feedbackTimersRef = useRef(new Map<number, number>())
  const [score, setScore] = useState(0)
  const [combo, setCombo] = useState(0)
  const [accuracy, setAccuracy] = useState(100)
  const [feedback, setFeedback] = useState<PlaytestFeedback[]>([])
  const [latestFeedbackId, setLatestFeedbackId] = useState(0)

  useEffect(() => {
    const timers = feedbackTimersRef.current
    return () => { timers.forEach(window.clearTimeout); timers.clear() }
  }, [])
  useImperativeHandle(ref, () => ({
    reset() {
      feedbackTimersRef.current.forEach(window.clearTimeout)
      feedbackTimersRef.current.clear()
      setFeedback([])
      setScore(0)
      setAccuracy(100)
      setCombo(0)
    },
    show({ lane, result, sprite, timing }, score, accuracy, combo) {
      setScore(score)
      setAccuracy(accuracy)
      setCombo(combo)
      const id = ++feedbackIdRef.current
      const previousTimer = feedbackTimersRef.current.get(lane)
      if (previousTimer) window.clearTimeout(previousTimer)
      setFeedback((items) => [...items.filter((item) => item.lane !== lane), { id, lane, result, sprite, timing }])
      setLatestFeedbackId(id)
      feedbackTimersRef.current.set(lane, window.setTimeout(() => {
        setFeedback((items) => items.filter((item) => item.id !== id))
        feedbackTimersRef.current.delete(lane)
      }, sprite === 'tap' ? Math.max(520, tapEffectDuration) : 520))
    },
  }), [tapEffectDuration])

  const judgmentFeedback = centeredJudgment ? feedback.filter(({ id }) => id === latestFeedbackId) : feedback
  const judgments = judgmentFeedback.map((effect) => <div
    key={effect.id}
    className={`playtest-judgment ${centeredJudgment ? 'centered' : 'on-lane'}`}
    style={centeredJudgment ? undefined : { left: `${laneX(effect.lane)}%` }}
  >
    <div className={`playtest-judge-text ${effect.result.toLowerCase()}`}>
      {effect.result === 'Red' ? text(redZoneCopy.hit.zh, redZoneCopy.hit.en) : effect.result}
      {effect.timing && <small data-timing={effect.timing}>{timingLabels[effect.timing]}</small>}
    </div>
  </div>)

  return <>
    {track && createPortal(<>
      {useAtlas && LANES.map((lane) => {
        const effect = feedback.find((item) => item.lane === lane && item.sprite === 'tap')
        return <ParticleSprite key={lane} playbackId={effect?.id ?? null} hidden={!effect}
          className={effect && `playtest-hit-effect ${effect.result.toLowerCase()}`}
          style={{ left: `${laneX(lane)}%` }}
          defaultSrc={tapSpriteSrc} atlas={particleAppearance?.tap} transformFrames reduceMotion={reduceMotion}
        />
      })}
      {feedback.map((effect) => effect.sprite === 'red' && <ParticleSprite
        key={effect.id} className="playtest-hit-effect red" style={{ left: `${laneX(effect.lane)}%` }}
        defaultSrc={redSprite} reduceMotion={reduceMotion}
      />)}
      {!centeredJudgment && judgments}
      {useAtlas && LANES.map((lane) => {
        const state = holdSprites.get(lane)
        return <ParticleSprite key={lane} playbackId={state ? 1 : null} hidden={!state}
          className={state && (state === 'finishing' ? 'playtest-hold-effect finishing' : 'playtest-hold-effect')}
          style={{ left: `${laneX(lane)}%` }}
          defaultSrc={holdSpriteSrc} atlas={particleAppearance?.hold} loop transformFrames reduceMotion={reduceMotion}
          onAnimationEnd={state === 'finishing' ? () => finishHoldSprite(lane) : undefined}
        />
      })}
    </>, track)}
    <aside className="playtest-score">
      <div>
        <span>{playHudLabels.score}</span>
        <strong>{score.toString().padStart(8, '0')}</strong>
        <div className="playtest-score-track" aria-hidden="true">
          <i style={{ transform: `scaleX(${score / MAX_SCORE})` }} />
        </div>
      </div>
      <div>
        <span>{playHudLabels.accuracy}</span>
        <strong>{accuracy.toFixed(2)}%</strong>
      </div>
    </aside>
    <div className="playtest-hud">
      <div className="playtest-combo" data-label={combo > 0 ? playHudLabels.combo : undefined}>
        {combo > 0 && <b key={combo}>{combo}</b>}
        {combo >= 100 && <i key={`streak-${Math.floor(combo / 100)}`} aria-hidden="true" />}
      </div>
      {centeredJudgment && judgments}
    </div>
  </>
}
