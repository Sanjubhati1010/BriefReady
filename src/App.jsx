import { useState } from 'react';
import { RequestForm } from './components/RequestForm.jsx';
import { PlaceholderSections } from './components/PlaceholderSections.jsx';
import { validateClientRequest } from './lib/requestUtils.js';
import { detectVagueTerms, validateItems } from './lib/analysisUtils.js';

export function App() {
  const [requestText, setRequestText] = useState('');
  const [validationError, setValidationError] = useState('');
  const [apiError, setApiError] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [analysisItems, setAnalysisItems] = useState(null);

  function handleRequestChange(nextValue) {
    setRequestText(nextValue);
    if (validationError) {
      setValidationError('');
    }
    if (apiError) {
      setApiError('');
    }
  }

  async function handleSubmit(event) {
    event.preventDefault();
    if (isLoading) {
      return;
    }

    const error = validateClientRequest(requestText);
    if (error) {
      setValidationError(error);
      setApiError('');
      return;
    }

    const submittedText = requestText;
    setValidationError('');
    setApiError('');
    setIsLoading(true);

    try {
      const response = await fetch('/api/analyse', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ text: submittedText }),
      });

      let payload = null;
      try {
        payload = await response.json();
      } catch {
        payload = null;
      }

      if (!response.ok) {
        const message =
          typeof payload?.error === 'string' && payload.error.trim()
            ? payload.error
            : 'Unable to analyse the request right now. Please try again.';
        setApiError(message);
        return;
      }

      const validated = validateItems(payload?.items, submittedText);
      const reviewed = detectVagueTerms(validated, submittedText);
      setAnalysisItems(reviewed);
    } catch {
      setApiError(
        'Could not connect to /api/analyse. Make sure the server is running and try again.'
      );
    } finally {
      setIsLoading(false);
    }
  }

  return (
    <div className="page-shell">
      <a className="skip-link" href="#main-content">
        Skip to main content
      </a>

      <header className="site-header">
        <div className="container">
          <h1 className="site-title">BriefReady</h1>
          <p className="site-description">
            Turn a client&apos;s project request into an editable brief separating what is
            confirmed, unclear, and missing without inventing requirements.
          </p>
        </div>
      </header>

      <main id="main-content" className="site-main">
        <div className="container">
          <RequestForm
            requestText={requestText}
            onRequestChange={handleRequestChange}
            onSubmit={handleSubmit}
            validationError={validationError}
            apiError={apiError}
            isLoading={isLoading}
          />
          <PlaceholderSections analysisItems={analysisItems} isLoading={isLoading} />
        </div>
      </main>
    </div>
  );
}

export default App;
