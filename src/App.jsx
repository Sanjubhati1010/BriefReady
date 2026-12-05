import { useState } from 'react';
import { RequestForm } from './components/RequestForm.jsx';
import { PlaceholderSections } from './components/PlaceholderSections.jsx';
import { validateClientRequest } from './lib/requestUtils.js';

export function App() {
  const [requestText, setRequestText] = useState('');
  const [validationError, setValidationError] = useState('');
  const [statusMessage, setStatusMessage] = useState('');

  function handleRequestChange(nextValue) {
    setRequestText(nextValue);
    if (validationError) {
      setValidationError('');
    }
    if (statusMessage) {
      setStatusMessage('');
    }
  }

  function handleSubmit(event) {
    event.preventDefault();

    const error = validateClientRequest(requestText);
    if (error) {
      setValidationError(error);
      setStatusMessage('');
      return;
    }

    setValidationError('');
    setStatusMessage(
      'AI analysis is not connected yet. The placeholder sections below will be populated once the backend is enabled.'
    );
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
            statusMessage={statusMessage}
          />
          <PlaceholderSections />
        </div>
      </main>
    </div>
  );
}

export default App;
