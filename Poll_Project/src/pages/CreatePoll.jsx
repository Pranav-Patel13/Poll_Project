import { useState } from 'react'

export default function CreatePoll() {
  const [question, setQuestion] = useState('')
  const [options, setOptions] = useState(['', ''])
  const [hours, setHours] = useState(24)
  const [creating, setCreating] = useState(false)
  const [shareUrl, setShareUrl] = useState('')

  function updateOption(i, val) {
    const next = [...options]
    next[i] = val
    setOptions(next)
  }

  function addOption() {
    if (options.length < 4) setOptions([...options, ''])
  }

  function removeOption(i) {
    if (options.length > 2) setOptions(options.filter((_, idx) => idx !== i))
  }

  async function onSubmit(e) {
    e.preventDefault()
    setCreating(true)
    try {
      const body = {
        question,
        options: options.every(o => o.trim().length > 0) ? options : [options.join('|')],
        expiryHours: hours,
      }
      const res = await fetch('/api/polls', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify(body),
      })
      const json = await res.json()
      if (!res.ok) throw new Error(json?.error || 'Failed')
      setShareUrl(json.shareUrl)
    } catch (e) {
      alert(e.message)
    } finally {
      setCreating(false)
    }
  }

  return (
    <div className="grid md:grid-cols-3 gap-6">
      <div className="md:col-span-2">
        <h2 className="text-2xl font-semibold mb-4">Create a poll</h2>
        <form onSubmit={onSubmit} className="space-y-4">
          <div>
            <label className="label">Question</label>
            <input className="input" value={question} onChange={e => setQuestion(e.target.value)} maxLength={120} required />
          </div>
          <div>
            <div className="flex items-center justify-between">
              <label className="label">Options (2–4)</label>
              <button type="button" className="btn-outline" onClick={addOption} disabled={options.length >= 4}>+ Add</button>
            </div>
            <div className="space-y-2 mt-2">
              {options.map((opt, i) => (
                <div key={i} className="flex gap-2">
                  <input className="input flex-1" value={opt} onChange={e => updateOption(i, e.target.value)} required />
                  <button type="button" className="btn-outline" onClick={() => removeOption(i)} disabled={options.length <= 2}>Remove</button>
                </div>
              ))}
            </div>
          </div>
          <div>
            <label className="label">Expiry (hours)</label>
            <input className="input max-w-28" type="number" min={1} max={72} value={hours} onChange={e => setHours(Number(e.target.value))} />
          </div>
          <div>
            <button type="submit" className="btn" disabled={creating}>Create</button>
          </div>
        </form>
      </div>
      <div className="md:col-span-1">
        <div className="card">
          <h3 className="font-medium mb-2">Share</h3>
          {!shareUrl && <p className="text-sm text-neutral-400">Create a poll to get a share link and QR.</p>}
          {shareUrl && (
            <div className="space-y-3">
              <a className="text-sm text-brand-600 hover:underline break-all" href={shareUrl} target="_blank" rel="noreferrer">{shareUrl}</a>
              <img className="rounded-md border border-neutral-800" src={`/api/polls/${shareUrl.split('/s/')[1]}/qr`} alt="QR" width={256} height={256} />
            </div>
          )}
        </div>
      </div>
    </div>
  )
}


