import { Navigate, useNavigate } from 'react-router'
import { Footer } from '../components/Layout'
import { TokenForm } from '../components/TokenForm'
import { useToken } from '../settings/hooks'

export const TOKENS_URL = 'https://www.wanikani.com/settings/personal_access_tokens'

export function OnboardingPage() {
  const [token, setToken] = useToken()
  const navigate = useNavigate()

  if (token) return <Navigate to="/" replace />

  return (
    <div className="app onboarding">
      <main className="container narrow main">
        <div className="brand brand-large">
          <span className="brand-mark" aria-hidden="true">
            鰐
          </span>
          WaniKani Dashboard
        </div>

        <section className="card">
          <h1>Connect your WaniKani account</h1>
          <p className="lead">
            See how consistently you studied this week, which items tripped you up, and drill them. Everything runs
            in your browser.
          </p>

          <ol className="steps">
            <li>
              Open{' '}
              <a href={TOKENS_URL} target="_blank" rel="noreferrer">
                WaniKani → Settings → API Tokens
              </a>
              .
            </li>
            <li>
              Generate a new token. Leave every permission box <strong>unchecked</strong>; this app only reads your
              data.
            </li>
            <li>Copy the token and paste it below.</li>
          </ol>

          <TokenForm
            submitLabel="Connect"
            onConnected={(newToken) => {
              setToken(newToken)
              navigate('/', { replace: true })
            }}
          />

          <p className="fine-print">
            The token is saved in this browser's local storage and only ever sent to api.wanikani.com. You can
            disconnect and delete everything from Settings at any time.
          </p>
        </section>
      </main>
      <Footer />
    </div>
  )
}
