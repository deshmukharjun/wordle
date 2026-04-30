export async function loadWords() {
  const [answersRes, validRes] = await Promise.all([
    fetch('/dictionary_wordle.txt'),
    fetch('/dictionary_english.txt'),
  ])
  const answersText = await answersRes.text()
  const validText   = await validRes.text()
  const answers = answersText.split('\n').map(w => w.trim().toLowerCase()).filter(w => w.length === 5)
  const valid = new Set([
    ...answers,
    ...validText.split('\n').map(w => w.trim().toLowerCase()).filter(w => w.length === 5),
  ])
  return { answers, valid }
}

export function pickAnswer(answers) {
  // Pick a random word per game session; persist so refresh keeps same word mid-game
  const key = 'wrd_session_word'
  const saved = sessionStorage.getItem(key)
  if (saved && answers.includes(saved)) return saved
  const word = answers[Math.floor(Math.random() * answers.length)]
  sessionStorage.setItem(key, word)
  return word
}

export function pickNewAnswer(answers) {
  // Force a fresh random word (called on Play Again)
  const word = answers[Math.floor(Math.random() * answers.length)]
  sessionStorage.setItem('wrd_session_word', word)
  return word
}
