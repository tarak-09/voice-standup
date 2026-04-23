// ─── State ───────────────────────────────────────────────────────────────────

const state = {
  step: 'IDLE',
  transcript: '',
  standup: null,       // StandupData
  jiraResults: [],     // [{blockerId, key, url, status}]
  slackSummary: '',
  audioFile: null,
  audioUrl: null,
  errorMsg: '',
  errorStep: null,
  editingSlack: false,
}

const HISTORY_KEY = 'standup_history'
const MAX_HISTORY = 10

// ─── History helpers ─────────────────────────────────────────────────────────

function loadHistory() {
  try { return JSON.parse(localStorage.getItem(HISTORY_KEY) || '[]') } catch { return [] }
}

function saveHistory(entry) {
  const history = [entry, ...loadHistory()].slice(0, MAX_HISTORY)
  localStorage.setItem(HISTORY_KEY, JSON.stringify(history))
  return history
}

function clearHistory() {
  localStorage.removeItem(HISTORY_KEY)
}

// ─── Render ───────────────────────────────────────────────────────────────────

const STEPS = ['idle', 'recording', 'review', 'transcribing', 'extracting', 'review-standup', 'done', 'error']

function show(id) {
  const el = document.getElementById(id)
  if (el) { el.classList.remove('hidden'); el.classList.add('flex') }
}

function hide(id) {
  const el = document.getElementById(id)
  if (el) { el.classList.add('hidden'); el.classList.remove('flex') }
}

function render() {
  STEPS.forEach(s => hide(`step-${s}`))

  const stepId = 'step-' + state.step.toLowerCase().replace(/_/g, '-')
  show(stepId)

  if (state.step === 'IDLE') {
    const history = loadHistory()
    const label = document.getElementById('last-standup-label')
    if (history.length > 0) {
      const ago = Math.round((Date.now() - new Date(history[0].timestamp)) / 3600000)
      label.textContent = `Last standup: ${ago < 1 ? 'just now' : ago + 'h ago'}`
      label.classList.remove('hidden')
    } else {
      label.classList.add('hidden')
    }
  }

  if (state.step === 'EXTRACTING') {
    if (state.transcript) {
      document.getElementById('transcript-text').textContent = state.transcript
      document.getElementById('transcript-details').classList.remove('hidden')
    }
  }

  if (state.step === 'REVIEW_STANDUP') {
    renderStandupCard()
    if (state.transcript) {
      document.getElementById('transcript-text-2').textContent = state.transcript
      document.getElementById('transcript-details-2').classList.remove('hidden')
    }
    renderSlackPreview()
    const jiraBtn = document.getElementById('btn-create-jira')
    if (state.standup?.blockers?.length > 0) {
      jiraBtn.classList.remove('hidden')
      if (state.jiraResults.length > 0) {
        jiraBtn.textContent = '✓ Jira tickets created'
        jiraBtn.disabled = true
        jiraBtn.classList.add('opacity-50', 'cursor-not-allowed')
      } else {
        jiraBtn.textContent = 'Create Jira Tickets'
        jiraBtn.disabled = false
        jiraBtn.classList.remove('opacity-50', 'cursor-not-allowed')
      }
    } else {
      jiraBtn.classList.add('hidden')
    }
  }

  if (state.step === 'DONE') {
    const created = state.jiraResults.filter(r => r.status === 'created')
    const jiraSection = document.getElementById('jira-results')
    const jiraList = document.getElementById('jira-list')
    if (created.length > 0) {
      jiraList.innerHTML = created.map(r => `
        <li>
          <a href="${r.url}" target="_blank" rel="noopener noreferrer"
             class="inline-flex items-center gap-1.5 text-sm font-mono text-blue-400 hover:text-blue-300 transition-colors">
            <span class="px-1.5 py-0.5 rounded bg-blue-900/40 border border-blue-800/50">${r.key}</span>
            <svg class="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M10 6H6a2 2 0 00-2 2v10a2 2 0 002 2h10a2 2 0 002-2v-4M14 4h6m0 0v6m0-6L10 14"/>
            </svg>
          </a>
        </li>`).join('')
      jiraSection.classList.remove('hidden')
    } else {
      jiraSection.classList.add('hidden')
    }
  }

  if (state.step === 'ERROR') {
    const titles = { TRANSCRIBING: 'Transcription failed', EXTRACTING: 'Extraction failed', POSTING: 'Posting failed' }
    document.getElementById('error-title').textContent = titles[state.errorStep] || 'Something went wrong'
    document.getElementById('error-msg').textContent = state.errorMsg
  }
}

// ─── Standup card rendering ───────────────────────────────────────────────────

const MOOD = {
  'on-track': { bg: 'bg-green-900/40', text: 'text-green-400', label: 'On Track' },
  'at-risk':  { bg: 'bg-amber-900/40',  text: 'text-amber-400',  label: 'At Risk'  },
  'blocked':  { bg: 'bg-red-900/40',   text: 'text-red-400',   label: 'Blocked'   },
}

function renderStandupCard() {
  const s = state.standup
  if (!s) return

  const m = MOOD[s.mood] || MOOD['on-track']
  const badge = document.getElementById('mood-badge')
  badge.className = `px-3 py-1 rounded-full text-xs font-semibold ${m.bg} ${m.text}`
  badge.textContent = m.label

  renderList('yesterday', s.yesterday, 'section-yesterday', 'list-yesterday', 'bg-slate-600')
  renderList('today',     s.today,     'section-today',     'list-today',     'bg-blue-500/60')
  renderBlockers(s.blockers)
}

function renderList(_, items, sectionId, listId, dotColor) {
  const section = document.getElementById(sectionId)
  const list    = document.getElementById(listId)
  if (!items || items.length === 0) { section.classList.add('hidden'); return }
  section.classList.remove('hidden')
  list.innerHTML = items.map(item => `
    <li class="flex items-start gap-3 px-4 py-3 text-sm text-slate-300">
      <span class="mt-0.5 w-1 h-4 rounded-full ${dotColor} flex-shrink-0"></span>
      ${escHtml(item)}
    </li>`).join('')
}

function renderBlockers(blockers) {
  const section = document.getElementById('section-blockers')
  const list    = document.getElementById('list-blockers')
  if (!blockers || blockers.length === 0) { section.classList.add('hidden'); return }
  section.classList.remove('hidden')
  list.innerHTML = blockers.map(b => {
    const result = state.jiraResults.find(r => r.blockerId === b.id && r.status === 'created')
    const ticketHtml = result
      ? `<a href="${result.url}" target="_blank" rel="noopener noreferrer"
            class="inline-flex items-center gap-1 text-xs font-mono text-blue-400 hover:text-blue-300 transition-colors">
           <span class="px-1.5 py-0.5 rounded bg-blue-900/40 border border-blue-800/50">${result.key}</span>
           <svg class="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24">
             <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M10 6H6a2 2 0 00-2 2v10a2 2 0 002 2h10a2 2 0 002-2v-4M14 4h6m0 0v6m0-6L10 14"/>
           </svg>
         </a>`
      : (state.jiraResults.find(r => r.blockerId === b.id)?.status === 'failed'
          ? `<span class="text-xs text-red-400">Jira ticket creation failed</span>`
          : '')
    return `
      <li class="flex items-start gap-3 px-4 py-3">
        <span class="mt-0.5 w-1 h-4 rounded-full bg-red-500/60 flex-shrink-0"></span>
        <div class="flex flex-col gap-1 min-w-0">
          <span class="text-sm text-slate-300">${escHtml(b.description)}</span>
          ${ticketHtml}
        </div>
      </li>`
  }).join('')
}

function renderSlackPreview() {
  document.getElementById('slack-summary-display').textContent = state.slackSummary
  document.getElementById('slack-summary-edit').value = state.slackSummary
}

// ─── History drawer ───────────────────────────────────────────────────────────

function openDrawer() {
  const history = loadHistory()
  renderHistoryList(history)
  document.getElementById('history-overlay').classList.remove('opacity-0', 'pointer-events-none')
  document.getElementById('history-drawer').classList.remove('translate-x-full')
}

function closeDrawer() {
  document.getElementById('history-overlay').classList.add('opacity-0', 'pointer-events-none')
  document.getElementById('history-drawer').classList.add('translate-x-full')
}

function renderHistoryList(history) {
  const list   = document.getElementById('history-list')
  const footer = document.getElementById('history-footer')

  if (history.length === 0) {
    list.innerHTML = '<p class="text-sm text-slate-500 text-center mt-8">No standups yet.</p>'
    footer.classList.add('hidden')
    return
  }

  footer.classList.remove('hidden')
  list.innerHTML = history.map((item, idx) => {
    const m       = MOOD[item.standup.mood] || MOOD['on-track']
    const dateStr = new Date(item.timestamp).toLocaleString('en-US', { weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })
    const preview = item.standup.today?.[0] || 'No items'
    return `
      <details class="bg-slate-800 rounded-lg overflow-hidden group">
        <summary class="flex items-center justify-between px-4 py-3 cursor-pointer hover:bg-slate-700/50 transition-colors">
          <div class="flex flex-col gap-0.5 min-w-0">
            <span class="text-xs text-slate-500">${dateStr}</span>
            <span class="text-sm text-slate-300 truncate">${escHtml(preview)}</span>
          </div>
          <div class="flex items-center gap-2 ml-3 flex-shrink-0">
            <span class="px-2 py-0.5 rounded-full text-xs font-semibold ${m.bg} ${m.text}">${m.label}</span>
            ${item.slackPosted ? '<span class="text-xs text-slate-500">✓ Slack</span>' : ''}
          </div>
        </summary>
        <div class="px-4 pb-4 space-y-3">
          ${miniStandupCard(item.standup)}
          <button onclick="repostFromHistory(${idx})" class="w-full py-1.5 rounded-lg bg-slate-700 hover:bg-slate-600 text-sm text-white transition-colors">Re-post to Slack</button>
        </div>
      </details>`
  }).join('')
}

function miniStandupCard(standup) {
  const sections = [
    { label: 'Yesterday', color: 'text-slate-400', items: standup.yesterday },
    { label: 'Today',     color: 'text-blue-400',  items: standup.today     },
    { label: 'Blockers',  color: 'text-red-400',   items: standup.blockers?.map(b => b.description) },
  ]
  return sections.filter(s => s.items?.length > 0).map(s => `
    <div class="bg-slate-900/50 rounded-lg overflow-hidden text-sm">
      <div class="px-3 py-1.5 text-xs font-semibold uppercase tracking-wider ${s.color}">${s.label}</div>
      <ul class="divide-y divide-slate-700/30">
        ${s.items.map(i => `<li class="px-3 py-2 text-slate-300">${escHtml(i)}</li>`).join('')}
      </ul>
    </div>`).join('')
}

async function repostFromHistory(idx) {
  const history = loadHistory()
  const item    = history[idx]
  if (!item) return
  try {
    await api('/api/slack', { standup: item.standup, jiraTickets: [] })
    const history2 = loadHistory()
    history2[idx].slackPosted = true
    localStorage.setItem(HISTORY_KEY, JSON.stringify(history2))
    renderHistoryList(history2)
  } catch (e) {
    alert('Failed to re-post to Slack: ' + e.message)
  }
}

// ─── Recording ────────────────────────────────────────────────────────────────

let mediaRecorder = null
let chunks        = []
let timerInterval = null
let animFrame     = null
let analyser      = null
let secondsLeft   = 60

function startRecording() {
  navigator.mediaDevices.getUserMedia({ audio: true }).then(stream => {
    const audioCtx = new AudioContext()
    const source   = audioCtx.createMediaStreamSource(stream)
    analyser       = audioCtx.createAnalyser()
    analyser.fftSize = 256
    source.connect(analyser)

    const mimeType = MediaRecorder.isTypeSupported('audio/webm') ? 'audio/webm' : 'audio/ogg'
    mediaRecorder  = new MediaRecorder(stream, { mimeType, audioBitsPerSecond: 128000 })
    chunks         = []

    mediaRecorder.ondataavailable = e => { if (e.data.size > 0) chunks.push(e.data) }
    mediaRecorder.onstop = () => {
      stream.getTracks().forEach(t => t.stop())
      stopAnimation()
      const blob = new Blob(chunks, { type: mimeType })
      const ext  = mimeType.includes('ogg') ? 'ogg' : 'webm'
      state.audioFile = new File([blob], `standup.${ext}`, { type: mimeType })
      state.audioUrl  = URL.createObjectURL(blob)
      document.getElementById('audio-playback').src = state.audioUrl
      state.step = 'REVIEW'
      render()
    }

    mediaRecorder.start(100)
    secondsLeft = 60
    state.step  = 'RECORDING'
    render()
    drawWaveform()

    timerInterval = setInterval(() => {
      secondsLeft--
      const m = Math.floor(secondsLeft / 60)
      const s = secondsLeft % 60
      document.getElementById('countdown').textContent = `${m}:${String(s).padStart(2, '0')}`
      if (secondsLeft <= 0) stopRecording()
    }, 1000)
  }).catch(err => {
    showError('RECORDING', 'Microphone access denied: ' + err.message)
  })
}

function stopRecording() {
  clearInterval(timerInterval)
  if (mediaRecorder && mediaRecorder.state !== 'inactive') mediaRecorder.stop()
}

function drawWaveform() {
  const canvas = document.getElementById('waveform')
  const ctx    = canvas.getContext('2d')
  const data   = new Uint8Array(analyser.frequencyBinCount)
  analyser.getByteFrequencyData(data)
  ctx.clearRect(0, 0, canvas.width, canvas.height)

  const barW = 3, gap = 2
  const bars = Math.floor(canvas.width / (barW + gap))
  const step = Math.floor(data.length / bars)

  for (let i = 0; i < bars; i++) {
    const v = data[i * step]
    const h = (v / 255) * canvas.height
    ctx.fillStyle = `rgba(59,130,246,${0.5 + (v / 255) * 0.5})`
    ctx.fillRect(i * (barW + gap), canvas.height - h, barW, h)
  }
  animFrame = requestAnimationFrame(drawWaveform)
}

function stopAnimation() {
  if (animFrame) { cancelAnimationFrame(animFrame); animFrame = null }
}

function resetRecorder() {
  stopAnimation()
  clearInterval(timerInterval)
  if (state.audioUrl) URL.revokeObjectURL(state.audioUrl)
  state.audioFile = null
  state.audioUrl  = null
}

// ─── API helpers ──────────────────────────────────────────────────────────────

async function api(url, body) {
  const opts = body instanceof FormData
    ? { method: 'POST', body }
    : { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }

  const res = await fetch(url, opts)
  if (!res.ok) {
    const err = await res.json().catch(() => ({ detail: 'Request failed' }))
    throw new Error(err.detail || 'Request failed')
  }
  return res.json()
}

// ─── Pipeline ─────────────────────────────────────────────────────────────────

async function runPipeline(file) {
  state.step = 'TRANSCRIBING'
  render()

  try {
    const fd = new FormData()
    fd.append('file', file)
    const { transcript } = await api('/api/transcribe', fd)
    state.transcript = transcript

    state.step = 'EXTRACTING'
    render()

    const standup = await api('/api/extract', { transcript })
    state.standup      = standup
    state.slackSummary = standup.slackSummary
    state.jiraResults  = []
    state.step         = 'REVIEW_STANDUP'
    render()
  } catch (e) {
    showError(state.step, e.message)
  }
}

async function createJiraTickets() {
  const btn = document.getElementById('btn-create-jira')
  btn.textContent = 'Creating Jira tickets…'
  btn.disabled    = true

  try {
    const results = await api('/api/jira', { blockers: state.standup.blockers })
    state.jiraResults = results
    renderBlockers(state.standup.blockers)
    render()
  } catch (e) {
    btn.textContent = 'Create Jira Tickets'
    btn.disabled    = false
    console.error('Jira error:', e)
  }
}

async function postToSlack(standupOverride) {
  const btn = document.getElementById('btn-post-slack')
  if (btn) { btn.textContent = 'Posting…'; btn.disabled = true }

  const standup = standupOverride || { ...state.standup, slackSummary: state.slackSummary }

  try {
    await api('/api/slack', { standup, jiraTickets: state.jiraResults })

    if (!standupOverride) {
      const entry = {
        id: crypto.randomUUID(),
        timestamp: new Date().toISOString(),
        standup,
        slackPosted: true,
      }
      saveHistory(entry)
      document.getElementById('done-label').textContent = 'Posted to Slack'
      state.step = 'DONE'
      render()
    }
  } catch (e) {
    showError('POSTING', e.message)
  } finally {
    if (btn) { btn.textContent = 'Post to Slack'; btn.disabled = false }
  }
}

function saveAndFinish() {
  const standup = { ...state.standup, slackSummary: state.slackSummary }
  const entry   = {
    id: crypto.randomUUID(),
    timestamp: new Date().toISOString(),
    standup,
    slackPosted: false,
  }
  saveHistory(entry)
  document.getElementById('done-label').textContent = 'Saved to history'
  state.step = 'DONE'
  render()
}

function reset() {
  resetRecorder()
  state.step        = 'IDLE'
  state.transcript  = ''
  state.standup     = null
  state.jiraResults = []
  state.slackSummary = ''
  state.errorMsg    = ''
  state.errorStep   = null
  state.editingSlack = false
  render()
}

function showError(step, msg) {
  state.step      = 'ERROR'
  state.errorStep = step
  state.errorMsg  = msg
  render()
}

// ─── Slack edit toggle ────────────────────────────────────────────────────────

function toggleSlackEdit(editing) {
  state.editingSlack = editing
  const display  = document.getElementById('slack-summary-display')
  const textarea = document.getElementById('slack-summary-edit')
  const doneBtn  = document.getElementById('btn-done-edit')
  const editBtn  = document.getElementById('btn-edit-slack')

  if (editing) {
    display.classList.add('hidden')
    textarea.classList.remove('hidden')
    doneBtn.classList.remove('hidden')
    editBtn.classList.add('hidden')
    textarea.focus()
  } else {
    state.slackSummary = textarea.value
    display.textContent = state.slackSummary
    display.classList.remove('hidden')
    textarea.classList.add('hidden')
    doneBtn.classList.add('hidden')
    editBtn.classList.remove('hidden')
  }
}

// ─── Utility ──────────────────────────────────────────────────────────────────

function escHtml(str) {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
}

// ─── Event wiring ─────────────────────────────────────────────────────────────

document.getElementById('btn-start').addEventListener('click', startRecording)
document.getElementById('btn-stop').addEventListener('click', stopRecording)
document.getElementById('btn-use').addEventListener('click', () => runPipeline(state.audioFile))
document.getElementById('btn-rerecord').addEventListener('click', () => { resetRecorder(); state.step = 'IDLE'; render() })

document.getElementById('btn-create-jira').addEventListener('click', createJiraTickets)
document.getElementById('btn-post-slack').addEventListener('click', () => postToSlack())
document.getElementById('btn-skip-slack').addEventListener('click', saveAndFinish)
document.getElementById('btn-start-over').addEventListener('click', reset)
document.getElementById('btn-new-standup').addEventListener('click', reset)
document.getElementById('btn-try-again').addEventListener('click', reset)

document.getElementById('btn-edit-slack').addEventListener('click', () => toggleSlackEdit(true))
document.getElementById('btn-done-edit').addEventListener('click', () => toggleSlackEdit(false))

document.getElementById('btn-history').addEventListener('click', openDrawer)
document.getElementById('btn-close-drawer').addEventListener('click', closeDrawer)
document.getElementById('history-overlay').addEventListener('click', closeDrawer)
document.getElementById('btn-clear-history').addEventListener('click', () => { clearHistory(); renderHistoryList([]) })

document.addEventListener('keydown', e => { if (e.key === 'Escape') closeDrawer() })

// ─── Boot ─────────────────────────────────────────────────────────────────────

render()
