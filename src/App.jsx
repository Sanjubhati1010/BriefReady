import { useState } from 'react';
import { RequestForm } from './components/RequestForm.jsx';
import { PlaceholderSections } from './components/PlaceholderSections.jsx';
import {
  validateClientReply,
  validateClientRequest,
} from './lib/requestUtils.js';
import { EXAMPLE_REQUEST } from './lib/constants.js';
import {
  detectVagueTerms,
  mergeVagueTerms,
  summarizeMergeChanges,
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

  // Follow-up client reply merge state
  const [replyText, setReplyText] = useState('');
  const [mergedReplyText, setMergedReplyText] = useState('');
  const [replyVagueMatches, setReplyVagueMatches] = useState([]);
  const [replyValidationError, setReplyValidationError] = useState('');
  const [mergeApiError, setMergeApiError] = useState('');
  const [mergeStatusMessage, setMergeStatusMessage] = useState('');
  const [isMerging, setIsMerging] = useState(false);

  // Editable output sections generated deterministically in code (no extra AI calls)
  const [draftBriefText, setDraftBriefText] = useState('');
  const [checklistItems, setChecklistItems] = useState([]);
  const [clientQuestions, setClientQuestions] = useState([]);

  function applyReviewedItems(nextItems) {
    setAnalysisItems(nextItems);
    setDraftBriefText(buildDraftBrief(nextItems));
    setChecklistItems(buildDeliverablesChecklist(nextItems));
    setClientQuestions(buildClientQuestions(nextItems));
  }

  function handleRequestChange(nextValue) {
    setRequestText(nextValue);
    if (validationError) setValidationError('');
    if (apiError) setApiError('');
  }

  function handleUseExample() {
    setRequestText(EXAMPLE_REQUEST);
    if (validationError) setValidationError('');
    if (apiError) setApiError('');
  }

  function handleReplyChange(nextValue) {
    setReplyText(nextValue);
    if (replyValidationError) setReplyValidationError('');
    if (mergeApiError) setMergeApiError('');
  }

  async function handleSubmit(event) {
    event.preventDefault();
    if (isLoading || isMerging) {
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
    setReplyValidationError('');
    setMergeApiError('');
    setMergeStatusMessage('');
    setIsLoading(true);

    try {
      const response = await fetch('/api/analyse', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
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

      const { items: validatedItems, correctedCount: verifiedCorrections } =
        validateItems(submittedText, payload?.items);
      const matches = detectVagueTerms(submittedText);
      const reviewedItems = mergeVagueTerms(validatedItems, submittedText);

      setAnalysedText(submittedText);
      setVagueMatches(matches);
      setMergedReplyText('');
      setReplyVagueMatches([]);
      setReplyText('');
      setCorrectedCount(verifiedCorrections);
      applyReviewedItems(reviewedItems);
    } catch {
      setApiError(
        'Could not connect to /api/analyse. Make sure the server is running and try again.'
      );
    } finally {
      setIsLoading(false);
    }
  }

  async function handleMergeSubmit(event) {
    event.preventDefault();
    if (isLoading || isMerging || !Array.isArray(analysisItems)) {
      return;
    }

    const error = validateClientReply(replyText);
    if (error) {
      setReplyValidationError(error);
      setMergeApiError('');
      return;
    }

    const submittedReply = replyText;
    setReplyValidationError('');
    setMergeApiError('');
    setMergeStatusMessage('');
    setIsMerging(true);

    try {
      const response = await fetch('/api/merge', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          originalText: analysedText,
          items: analysisItems,
          replyText: submittedReply,
        }),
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
            : 'Unable to merge the client reply right now. Please try again.';
        setMergeApiError(message);
        return;
      }

      // Validate quotes against BOTH original request and client reply
      const combinedText = `${analysedText}\n\n${submittedReply}`;
      const { items: validatedItems, correctedCount: verifiedCorrections } =
        validateItems(combinedText, payload?.items);

      // Scan the new reply for vague terms without re-flagging already resolved items
      const replyMatches = detectVagueTerms(submittedReply);
      const nextItems = mergeVagueTerms(validatedItems, submittedReply);
      const { summaryText } = summarizeMergeChanges(analysisItems, nextItems);

      setMergedReplyText(submittedReply);
      setReplyVagueMatches(replyMatches);
      setCorrectedCount(verifiedCorrections);
      setMergeStatusMessage(summaryText);
      applyReviewedItems(nextItems);
    } catch {
      setMergeApiError(
        'Could not connect to /api/merge. Make sure the server is running and try again.'
      );
    } finally {
      setIsMerging(false);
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
            onUseExample={handleUseExample}
            onSubmit={handleSubmit}
            validationError={validationError}
            apiError={apiError}
            isLoading={isLoading}
          />
          <PlaceholderSections
            analysisItems={analysisItems}
            analysedText={analysedText}
            mergedReplyText={mergedReplyText}
            vagueMatches={vagueMatches}
            replyVagueMatches={replyVagueMatches}
            correctedCount={correctedCount}
            replyText={replyText}
            onReplyChange={handleReplyChange}
            onMergeSubmit={handleMergeSubmit}
            replyValidationError={replyValidationError}
            mergeApiError={mergeApiError}
            mergeStatusMessage={mergeStatusMessage}
            isMerging={isMerging}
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
