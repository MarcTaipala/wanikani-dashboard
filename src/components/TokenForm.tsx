import { useId, useState, type FormEvent } from 'react'
import { WaniKaniClient } from '../api/client'
import type { UserData } from '../api/types'
import { describeError } from '../lib/errors'

interface Props {
  submitLabel: string
  /** Called with the checked token and the account it belongs to. */
  onConnected: (token: string, user: UserData) => void
  onCancel?: () => void
}

/** Token input that checks the token with WaniKani before handing it over. */
export function TokenForm({ submitLabel, onConnected, onCancel }: Props) {
  const inputId = useId()
  const errorId = useId()
  const [value, setValue] = useState('')
  const [reveal, setReveal] = useState(false)
  const [checking, setChecking] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function onSubmit(event: FormEvent) {
    event.preventDefault()
    const token = value.trim()
    if (!token) {
      setError('Paste your API token first.')
      return
    }
    setChecking(true)
    setError(null)
    try {
      const user = await new WaniKaniClient(token, { maxRetries: 1 }).getUser()
      onConnected(token, user.data)
    } catch (err) {
      setError(describeError(err).message)
      setChecking(false)
    }
  }

  return (
    <form className="token-form" onSubmit={onSubmit} noValidate>
      <label htmlFor={inputId}>API token</label>
      <div className="token-input-row">
        <input
          id={inputId}
          type={reveal ? 'text' : 'password'}
          autoComplete="off"
          spellCheck={false}
          placeholder="xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx"
          value={value}
          onChange={(e) => setValue(e.target.value)}
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? errorId : undefined}
          disabled={checking}
        />
        <button type="button" className="button ghost" onClick={() => setReveal((r) => !r)}>
          {reveal ? 'Hide' : 'Show'}
        </button>
      </div>
      {error && (
        <p id={errorId} className="form-error" role="alert">
          {error}
        </p>
      )}
      <div className="form-actions">
        <button type="submit" className="button primary" disabled={checking}>
          {checking ? 'Checking token…' : submitLabel}
        </button>
        {onCancel && (
          <button type="button" className="button ghost" onClick={onCancel} disabled={checking}>
            Cancel
          </button>
        )}
      </div>
    </form>
  )
}
