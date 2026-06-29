import { useState, useEffect, useRef, useCallback } from 'react'
import './App.css'

const PRESETS = [
  { label: '30s', seconds: 30 },
  { label: '1m', seconds: 60 },
  { label: '2m', seconds: 120 },
  { label: '5m', seconds: 300 },
  { label: '10m', seconds: 600 },
]

const RING_RADIUS = 180
const RING_CIRCUMFERENCE = 2 * Math.PI * RING_RADIUS

function formatTime(seconds) {
  const m = Math.floor(seconds / 60)
  const s = seconds % 60
  if (m > 0) return `${m}:${String(s).padStart(2, '0')}`
  return `${s}`
}

function getRingColor(ratio) {
  if (ratio > 0.5) return '#22c55e'
  if (ratio > 0.2) return '#f59e0b'
  return '#ef4444'
}

function playTimesUpSound(audioCtx) {
  const now = audioCtx.currentTime

  const tones = [
    { freq: 880, start: 0,    dur: 0.15 },
    { freq: 740, start: 0.15, dur: 0.15 },
    { freq: 622, start: 0.30, dur: 0.15 },
    { freq: 494, start: 0.45, dur: 0.15 },
    { freq: 370, start: 0.60, dur: 0.25 },
    { freq: 220, start: 0.85, dur: 0.80 },
  ]

  tones.forEach(({ freq, start, dur }) => {
    const osc = audioCtx.createOscillator()
    const gain = audioCtx.createGain()
    osc.connect(gain)
    gain.connect(audioCtx.destination)
    osc.type = 'sawtooth'
    osc.frequency.setValueAtTime(freq, now + start)
    gain.gain.setValueAtTime(0.0001, now + start)
    gain.gain.exponentialRampToValueAtTime(0.4, now + start + 0.02)
    gain.gain.exponentialRampToValueAtTime(0.0001, now + start + dur)
    osc.start(now + start)
    osc.stop(now + start + dur + 0.05)
  })
}

export default function App() {
  const [duration, setDuration] = useState(60)
  const [timeLeft, setTimeLeft] = useState(60)
  const [running, setRunning] = useState(false)
  const [finished, setFinished] = useState(false)
  const [customInput, setCustomInput] = useState('')
  const [customError, setCustomError] = useState(false)
  const [activePreset, setActivePreset] = useState(60)
  const intervalRef = useRef(null)
  const audioCtxRef = useRef(null)

  const getAudioCtx = useCallback(() => {
    if (!audioCtxRef.current) {
      audioCtxRef.current = new (window.AudioContext || window.webkitAudioContext)()
    }
    return audioCtxRef.current
  }, [])

  const stopTimer = useCallback(() => {
    clearInterval(intervalRef.current)
    intervalRef.current = null
  }, [])

  const reset = useCallback((newDuration) => {
    stopTimer()
    setRunning(false)
    setFinished(false)
    setTimeLeft(newDuration)
    setDuration(newDuration)
  }, [stopTimer])

  const start = useCallback(() => {
    if (finished) return
    const ctx = getAudioCtx()
    if (ctx.state === 'suspended') ctx.resume()
    setRunning(true)
  }, [finished, getAudioCtx])

  const pause = useCallback(() => {
    setRunning(false)
    stopTimer()
  }, [stopTimer])

  useEffect(() => {
    if (!running) return
    intervalRef.current = setInterval(() => {
      setTimeLeft(prev => {
        if (prev <= 1) {
          clearInterval(intervalRef.current)
          setRunning(false)
          setFinished(true)
          playTimesUpSound(getAudioCtx())
          return 0
        }
        return prev - 1
      })
    }, 1000)
    return () => clearInterval(intervalRef.current)
  }, [running, getAudioCtx])

  const handlePreset = (seconds) => {
    reset(seconds)
    setActivePreset(seconds)
    setCustomInput('')
    setCustomError(false)
  }

  const handleCustomSubmit = (e) => {
    e.preventDefault()
    const val = customInput.trim()
    let seconds = 0
    if (/^\d+$/.test(val)) {
      seconds = parseInt(val, 10)
    } else if (/^\d+:\d{1,2}$/.test(val)) {
      const [m, s] = val.split(':').map(Number)
      seconds = m * 60 + s
    }
    if (seconds > 0 && seconds <= 3600) {
      reset(seconds)
      setActivePreset(null)
      setCustomError(false)
    } else {
      setCustomError(true)
    }
  }

  const ratio = duration > 0 ? timeLeft / duration : 0
  const dashOffset = RING_CIRCUMFERENCE * (1 - ratio)
  const ringColor = finished ? '#ef4444' : getRingColor(ratio)

  return (
    <div className={`app ${finished ? 'finished' : ''}`}>
      <div className="timer-wrap">
        <svg className="ring" viewBox="0 0 400 400" width="400" height="400">
          <circle className="ring-track" cx="200" cy="200" r={RING_RADIUS} />
          <circle
            className="ring-progress"
            cx="200" cy="200" r={RING_RADIUS}
            stroke={ringColor}
            strokeDasharray={RING_CIRCUMFERENCE}
            strokeDashoffset={dashOffset}
          />
        </svg>
        <div className="time-display" style={{ color: ringColor }}>
          {formatTime(timeLeft)}
        </div>
        {finished && <div className="time-up-label">TIME'S UP</div>}
      </div>

      <div className="controls">
        <div className="presets">
          {PRESETS.map(p => (
            <button
              key={p.seconds}
              className={`preset-btn ${activePreset === p.seconds && !customInput ? 'active' : ''}`}
              onClick={() => handlePreset(p.seconds)}
            >
              {p.label}
            </button>
          ))}
        </div>

        <form className="custom-form" onSubmit={handleCustomSubmit}>
          <input
            className={`custom-input ${customError ? 'error' : ''}`}
            type="text"
            placeholder="MM:SS or seconds"
            value={customInput}
            onChange={e => { setCustomInput(e.target.value); setCustomError(false) }}
          />
          <button type="submit" className="custom-set-btn">Set</button>
        </form>

        <div className="action-buttons">
          {!running && !finished && (
            <button className="action-btn start-btn" onClick={start} disabled={timeLeft === 0}>
              {timeLeft < duration && timeLeft > 0 ? 'Resume' : 'Start'}
            </button>
          )}
          {running && (
            <button className="action-btn pause-btn" onClick={pause}>Pause</button>
          )}
          {(running || finished || timeLeft < duration) && (
            <button className="action-btn reset-btn" onClick={() => reset(duration)}>Reset</button>
          )}
        </div>
      </div>
    </div>
  )
}
