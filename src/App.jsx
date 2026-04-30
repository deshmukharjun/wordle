import { useState, useEffect, useCallback, useRef } from 'react'
import { loadWords, pickAnswer, pickNewAnswer } from './words'

const ROWS = 6
const COLS = 5
const FLIP_DURATION = 500
const FLIP_STAGGER  = 300

const KEYBOARD_ROWS = [
  ['Q','W','E','R','T','Y','U','I','O','P'],
  ['A','S','D','F','G','H','J','K','L'],
  ['ENTER','Z','X','C','V','B','N','M','⌫'],
]

function scoreGuess(guess, answer) {
  const result   = Array(COLS).fill('absent')
  const ansArr   = answer.split('')
  const guessArr = guess.split('')
  const used     = Array(COLS).fill(false)
  guessArr.forEach((ch, i) => {
    if (ch === ansArr[i]) { result[i] = 'correct'; used[i] = true }
  })
  guessArr.forEach((ch, i) => {
    if (result[i] === 'correct') return
    const j = ansArr.findIndex((a, idx) => a === ch && !used[idx])
    if (j !== -1) { result[i] = 'present'; used[j] = true }
  })
  return result
}

function getKeyStates(guesses, answer) {
  const s = {}
  guesses.forEach(({ word, result }) => {
    word.split('').forEach((ch, i) => {
      const key = ch.toUpperCase()
      const cur = s[key], next = result[i]
      if (next === 'correct') s[key] = 'correct'
      else if (next === 'present' && cur !== 'correct') s[key] = 'present'
      else if (!cur) s[key] = 'absent'
    })
  })
  return s
}

function defaultStats() { return { played:0, wins:0, streak:0, maxStreak:0, dist:[0,0,0,0,0,0] } }
function loadStats()    { try { return JSON.parse(localStorage.getItem('wrd_stats')) || defaultStats() } catch { return defaultStats() } }
function saveStats(s)   { localStorage.setItem('wrd_stats', JSON.stringify(s)) }
function loadSaved()    { try { return JSON.parse(localStorage.getItem('wrd_game'))  } catch { return null } }
function saveSaved(s)   { localStorage.setItem('wrd_game',  JSON.stringify(s)) }

export default function App() {
  const [wordData,  setWordData]  = useState(null)
  const [answer,    setAnswer]    = useState('')
  const [guesses,   setGuesses]   = useState([])     // [{word, result}]
  const [current,   setCurrent]   = useState('')
  const [revealing, setRevealing] = useState(null)   // {word, result, rowIndex}
  const [shakeRow,  setShakeRow]  = useState(null)
  const [bounceRow, setBounceRow] = useState(null)
  const [gameOver,  setGameOver]  = useState(false)
  const [won,       setWon]       = useState(false)
  const [toasts,    setToasts]    = useState([])
  const [stats,     setStats]     = useState(loadStats)
  const [showModal, setShowModal] = useState(false)
  const locked = useRef(false)

  useEffect(() => {
    loadWords().then(data => {
      setWordData(data)
      const ans   = pickAnswer(data.answers)
      const saved = loadSaved()
      if (saved?.answer === ans) {
        setGuesses(saved.guesses || [])
        setGameOver(saved.gameOver || false)
        setWon(saved.won || false)
        if (saved.gameOver) setTimeout(() => setShowModal(true), 300)
      }
      setAnswer(ans)
    })
  }, [])

  const toast = useCallback((msg, dur = 1600) => {
    const id = Date.now() + Math.random()
    setToasts(t => [...t, { id, msg }])
    setTimeout(() => setToasts(t => t.filter(x => x.id !== id)), dur)
  }, [])

  const commit = useCallback((word, result, rowIndex, currentGuesses) => {
    const newGuesses = [...currentGuesses, { word, result }]
    setGuesses(newGuesses)
    setRevealing(null)
    const isWin  = result.every(r => r === 'correct')
    const isLoss = !isWin && newGuesses.length === ROWS

    if (isWin || isLoss) {
      const ns = { ...stats }
      ns.played++
      if (isWin) {
        ns.wins++; ns.streak++
        ns.maxStreak = Math.max(ns.maxStreak, ns.streak)
        ns.dist[newGuesses.length - 1]++
      } else { ns.streak = 0 }
      setStats(ns); saveStats(ns)
      setGameOver(true); setWon(isWin)
      saveSaved({ answer, guesses: newGuesses, gameOver: true, won: isWin })
      if (isWin) {
        const msgs = ['Genius!','Magnificent!','Impressive!','Splendid!','Great!','Phew!']
        toast(msgs[newGuesses.length - 1] ?? 'Nice!')
        setBounceRow(rowIndex)
        setTimeout(() => { setBounceRow(null); setShowModal(true) }, 2000)
      } else {
        toast(answer.toUpperCase(), 3000)
        setTimeout(() => setShowModal(true), 2200)
      }
    } else {
      saveSaved({ answer, guesses: newGuesses, gameOver: false, won: false })
    }
    locked.current = false
  }, [answer, stats, toast])

  const handleKey = useCallback((key) => {
    if (locked.current || gameOver || !wordData) return
    const k = key.toUpperCase()
    if (k === '⌫' || k === 'BACKSPACE') { setCurrent(c => c.slice(0,-1)); return }
    if (k === 'ENTER') {
      if (current.length < COLS) {
        setShakeRow(guesses.length); setTimeout(() => setShakeRow(null), 600)
        toast('Not enough letters'); return
      }
      if (!wordData.valid.has(current.toLowerCase())) {
        setShakeRow(guesses.length); setTimeout(() => setShakeRow(null), 600)
        toast('Not in word list'); return
      }
      locked.current = true
      const result   = scoreGuess(current.toLowerCase(), answer)
      const rowIndex = guesses.length
      setRevealing({ word: current.toLowerCase(), result, rowIndex })
      setCurrent('')
      const delay = (COLS - 1) * FLIP_STAGGER + FLIP_DURATION + 50
      setTimeout(() => commit(current.toLowerCase(), result, rowIndex, guesses), delay)
      return
    }
    if (/^[A-Z]$/.test(k) && current.length < COLS) setCurrent(c => c + k.toLowerCase())
  }, [current, guesses, gameOver, wordData, answer, commit, toast])

  useEffect(() => {
    const fn = e => { if (!e.ctrlKey && !e.altKey && !e.metaKey) handleKey(e.key) }
    window.addEventListener('keydown', fn)
    return () => window.removeEventListener('keydown', fn)
  }, [handleKey])

  const resetGame = useCallback(() => {
    if (!wordData) return
    const newAns = pickNewAnswer(wordData.answers)
    setAnswer(newAns); setGuesses([]); setCurrent('')
    setGameOver(false); setWon(false); setShowModal(false)
    setRevealing(null); setBounceRow(null)
    saveSaved({ answer: newAns, guesses: [], gameOver: false, won: false })
  }, [wordData])

  const keyStates  = getKeyStates(guesses, answer)
  const maxDist    = Math.max(1, ...stats.dist)
  const currentRow = revealing ? revealing.rowIndex + 1 : guesses.length

  function renderTile(r, c) {
    if (r < guesses.length) {
      const { word, result } = guesses[r]
      const isBounce = bounceRow === r
      return (
        <div key={c} className={`tile ${result[c]}`}
          style={isBounce ? { animation:`bounce 0.6s ease ${c*100}ms both` } : undefined}>
          {word[c]?.toUpperCase()}
        </div>
      )
    }
    if (revealing && r === revealing.rowIndex) {
      const { word, result } = revealing
      return (
        <div key={c} className={`tile ${result[c]} flip`}
          style={{ animationDelay:`${c * FLIP_STAGGER}ms` }}>
          {word[c]?.toUpperCase()}
        </div>
      )
    }
    if (r === currentRow) {
      const letter = current[c] || ''
      return <div key={c} className={`tile${letter ? ' filled' : ''}`}>{letter.toUpperCase()}</div>
    }
    return <div key={c} className="tile" />
  }

  const winPct = stats.played ? Math.round(stats.wins / stats.played * 100) : 0

  return (
    <div id="app">
      <div className="toast-container">
        {toasts.map(t => <div key={t.id} className="toast">{t.msg}</div>)}
      </div>

      <header className="header">
        <div className="header-side" />
        <h1>Arjun's Wordle</h1>
        <div className="header-side header-right">
          <button className="header-btn" onClick={() => setShowModal(true)} aria-label="Statistics">
            <svg width="24" height="24" viewBox="0 0 24 24" fill="currentColor">
              <path d="M16 11V3H8v6H2v12h20V11h-6zm-6-6h4v14h-4V5zm-6 6h4v8H4v-8zm16 8h-4v-6h4v6z"/>
            </svg>
          </button>
        </div>
      </header>

      <div className="board-container">
        <div className="board">
          {Array.from({ length: ROWS }, (_, r) => (
            <div key={r} className={`row${shakeRow === r ? ' shake' : ''}`}>
              {Array.from({ length: COLS }, (_, c) => renderTile(r, c))}
            </div>
          ))}
        </div>
      </div>

      <div className="keyboard">
        {KEYBOARD_ROWS.map((row, r) => (
          <div key={r} className="keyboard-row">
            {row.map(k => (
              <button
                key={k}
                className={`key${k==='ENTER'||k==='⌫'?' wide':''}${keyStates[k]?' '+keyStates[k]:''}`}
                onPointerDown={e => { e.preventDefault(); handleKey(k) }}
              >{k}</button>
            ))}
          </div>
        ))}
      </div>

      {showModal && (
        <div className="modal-overlay" onClick={e => e.target===e.currentTarget && setShowModal(false)}>
          <div className="modal">
            <button className="modal-close" onClick={() => setShowModal(false)}>✕</button>
            <h2>Statistics</h2>

            <div className="stats-row">
              <div className="stat-item"><span className="stat-num">{stats.played}</span><span className="stat-label">Played</span></div>
              <div className="stat-item"><span className="stat-num">{winPct}</span><span className="stat-label">Win %</span></div>
              <div className="stat-item"><span className="stat-num">{stats.streak}</span><span className="stat-label">Current{'\n'}Streak</span></div>
              <div className="stat-item"><span className="stat-num">{stats.maxStreak}</span><span className="stat-label">Max{'\n'}Streak</span></div>
            </div>

            <div className="dist-section">
              <div className="dist-title">Guess Distribution</div>
              {stats.dist.map((count, i) => (
                <div key={i} className="dist-row">
                  <span className="dist-num">{i+1}</span>
                  <div className="dist-bar-wrap">
                    <div className={`dist-bar${won && guesses.length===i+1?' highlight':''}`}
                      style={{ width:`${Math.max(8,(count/maxDist)*100)}%` }}>
                      {count}
                    </div>
                  </div>
                </div>
              ))}
            </div>

            {gameOver && !won && (
              <div className="answer-reveal">
                <div className="answer-label">The answer was</div>
                <div className="answer-word">{answer}</div>
              </div>
            )}

            <button className="play-again" onClick={resetGame}>New Game</button>
          </div>
        </div>
      )}
    </div>
  )
}
