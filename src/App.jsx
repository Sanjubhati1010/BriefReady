import { useState } from 'react';
import { RequestForm } from './components/RequestForm.jsx';
import { PlaceholderSections } from './components/PlaceholderSections.jsx';
import { validateClientRequest } from './lib/requestUtils.js';
import {
  detectVagueTerms,
  mergeVagueTerms,
  validateItems,
} from './lib/analysisUtils.js';
import {
  buildClientQuestions,
  buildDeliverablesChecklist,
  buildDraftBrief,
} from './lib/briefGenerators.js';

export function App() {
  const [requestText, setRequestText] = useState('');
  const [validationError, setValidationError] = useState('');
  const [apiError, setApiError] = useState('');
  const [isLoading, setIsLoading] = useState(false);

  // Analysed state
  const [analysisItems, setAnalysisItems] = useState(null);
  const [analysedText, setAnalysedText] = useState('');
  const [vagueMatches, setVagueMatches] = useState([]);
  const [correctedCount, setCorrectedCount] = useState(0);

  // Editable output sections generated deterministically in code (no extra AI calls)
  const [draftBriefText, setDraftBriefText] = useState('');
  const [checklistItems, setChecklistItems] = useState([]);
  const [clientQuestions, setClientQuestions] = useState([]);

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

    // Reject empty, under-10-character, or over-limit requests before calling the API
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

      // Layer 1: verify quotes exist in the original text (downgrade unverified ones)
      const { items: validatedItems, correctedCount: verifiedCorrections } =
        validateItems(submittedText, payload?.items);

      // Layer 2: detect vague English/Hindi/Hinglish phrases and merge into Unclear
      const matches = detectVagueTerms(submittedText);
      const reviewedItems = mergeVagueTerms(validatedItems, submittedText);

      // Generate all three editable sections in code without calling the model again
      setAnalysedText(submittedText);
      setVagueMatches(matches);
      setCorrectedCount(verifiedCorrections);
      setAnalysisItems(reviewedItems);
      setDraftBriefText(buildDraftBrief(reviewedItems));
      setChecklistItems(buildDeliverablesChecklist(reviewedItems));
      setClientQuestions(buildClientQuestions(reviewedItems));
    } catch {
      setApiError(
        'Could not connect to /api/analyse. Make sure the server is running and try again.'
      );
    } finally {
      setIsLoading(false);
    }
  }

  function handleToggleChecklistItem(id) {
    setChecklistItems((prev) =>
      prev.map((item) =>
        item.id === id ? { ...item, checked: !item.checked } : item
      )
    );
  }

  function handleChangeChecklistText(id, nextText) {
    setChecklistItems((prev) =>
      prev.map((item) => (item.id === id ? { ...item, text: nextText } : item))
    );
  }

  function handleAddChecklistItem() {
    setChecklistItems((prev) => [
      ...prev,
      {
        id: `chk-custom-${Date.now()}`,
        text: 'New deliverable: To be confirmed',
        checked: false,
        status: 'tbc',
      },
    ]);
  }

  function handleRemoveChecklistItem(id) {
    setChecklistItems((prev) => prev.filter((item) => item.id !== id));
  }

  function handleChangeQuestionText(id, nextText) {
    setClientQuestions((prev) =>
      prev.map((question) =>
        question.id === id ? { ...question, text: nextText } : question
      )
    );
  }

  const activeError = validationError || apiError;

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
          <PlaceholderSections
            analysisItems={analysisItems}
            analysedText={analysedText}
            vagueMatches={vagueMatches}
            correctedCount={correctedCount}
            draftBriefText={draftBriefText}
            onDraftBriefChange={setDraftBriefText}
            checklistItems={checklistItems}
            onToggleChecklistItem={handleToggleChecklistItem}
            onChangeChecklistText={handleChangeChecklistText}
            onAddChecklistItem={handleAddChecklistItem}
            onRemoveChecklistItem={handleRemoveChecklistItem}
            clientQuestions={clientQuestions}
            onChangeQuestionText={handleChangeQuestionText}
            isLoading={isLoading}
            errorMessage={activeError}
          />
        </div>
      </main>
    </div>
  );
}

export default App;
