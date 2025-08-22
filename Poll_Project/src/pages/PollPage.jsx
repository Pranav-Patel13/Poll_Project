import { useEffect, useMemo, useRef, useState } from 'react'
import { useParams } from 'react-router-dom'

export default function PollPage() {
  const { id } = useParams()
  const [poll, setPoll] = useState(null)
  const [selected, setSelected] = useState(null)
  const [submitting, setSubmitting] = useState(false)
  const [results, setResults] = useState({ counts: [], total: 0, pct: [] })
  const [alreadyVotedIndex, setAlreadyVotedIndex] = useState(null)
  const [voteStatus, setVoteStatus] = useState('none') // 'none' | 'voted' | 'already'
  const [error, setError] = useState('')
  const eventSourceRef = useRef(null)

  // Hide results (including total votes) until the user has voted
  const hideUntilVoted = true

  async function load() {
    const res = await fetch(`/api/polls/${id}`, { credentials: 'include' })
    const json = await res.json()
    setPoll(json)
    setResults(json.results)
  }

  useEffect(() => {
    load()
  }, [id])

  useEffect(() => {
    if (!poll) return
    const es = new EventSource(`/api/polls/${id}/sse`)
    eventSourceRef.current = es
    es.addEventListener('results', (e) => {
      try { setResults(JSON.parse(e.data)) } catch {}
    })
    return () => es.close()
  }, [poll, id])

  const bars = useMemo(() => {
    return (poll?.options || []).map((opt, i) => ({
      label: opt,
      pct: results.pct?.[i] || 0,
      count: results.counts?.[i] || 0,
    }))
  }, [poll, results])

  async function vote() {
    if (selected == null) return
    setSubmitting(true)
    setError('')
    try {
      const idem = (globalThis.crypto && typeof globalThis.crypto.randomUUID === 'function')
        ? globalThis.crypto.randomUUID()
        : Math.random().toString(36).slice(2)
      const res = await fetch(`/api/polls/${id}/votes`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'Idempotency-Key': idem },
        credentials: 'include',
        body: JSON.stringify({ optionIndex: selected }),
      })
      let json = null
      try { json = await res.json() } catch { json = null }
      if (!res.ok) {
        setError(json?.error || `HTTP ${res.status}`)
        return
      }
      if (json?.error === 'already_voted') {
        setAlreadyVotedIndex(json.optionIndex)
        setVoteStatus('already')
      } else {
        // Mark as voted so results become visible
        setAlreadyVotedIndex(typeof json?.optionIndex === 'number' ? json.optionIndex : selected)
        setVoteStatus('voted')
      }
    } catch (e) {
      setError('Failed to vote')
    } finally {
      setSubmitting(false)
    }
  }

  if (!poll) return <div className="text-neutral-400">Loading…</div>

  const expired = poll.expired

  return (
    <div className="space-y-4">
      <h2 className="text-2xl font-semibold">{poll.question}</h2>
      {!expired && (
        <div className="space-y-3">
          <div role="group" className="space-y-2">
            {poll.options.map((opt, i) => (
              <label key={i} className={`flex items-center gap-2 p-2 rounded-md border ${alreadyVotedIndex === i ? 'border-indigo-600 bg-neutral-900' : 'border-neutral-800 hover:bg-neutral-900'}`}>
                <input className="accent-indigo-600" type="radio" name="opt" value={i} onChange={() => setSelected(i)} disabled={submitting} /> {opt}
              </label>
            ))}
          </div>
          <button className="btn" onClick={vote} disabled={selected == null || submitting}>Vote</button>
          {voteStatus === 'already' && (
            <div className="mt-1 text-amber-400">You've already voted. Highlighted your choice above.</div>
          )}
          {error && <div className="text-red-400">{error}</div>}
        </div>
      )}

      {(!hideUntilVoted || alreadyVotedIndex != null || expired) && (
        <div className="mt-4">
          <div className="text-sm text-neutral-400">Total votes: {results.total}</div>
          <div className="grid gap-3 mt-2">
            {bars.map((b, i) => (
              <div key={i}>
                <div className="flex justify-between text-sm">
                  <div className="text-neutral-300">{b.label}</div>
                  <div className="text-neutral-400">{b.pct}% ({b.count})</div>
                </div>
                <div className="h-2 bg-neutral-800 rounded-md overflow-hidden">
                  <div className="h-full bg-indigo-600 transition-all duration-300" style={{ width: `${b.pct}%` }} />
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  )
}


