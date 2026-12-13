import { useEffect, useRef, useState } from 'react';
import { StepGuide } from './components/StepGuide.jsx';
import { RequestForm } from './components/RequestForm.jsx';
import { PlaceholderSections } from './components/PlaceholderSections.jsx';
import {
  normalizePastedText,
  validateClientReply,
  validateClientRequest,
} from './lib/requestUtils.js';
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

const CLIENT_FETCH_TIMEOUT_MS = 62_000;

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
  const [hasEditedOutput, setHasEditedOutput] = useState(false);
  const [hasSharedOrExported, setHasSharedOrExported] = useState(false);

  // Synchronous in-flight locks + request IDs + AbortControllers prevent double submits
  // and guarantee stale responses are ignored/cancelled if input changes mid-request.
  const analyseInFlightRef = useRef(false);
  const analyseRequestIdRef = useRef(0);
  const analyseAbortRef = useRef(null);

  const mergeInFlightRef = useRef(false);
  const mergeRequestIdRef = useRef(0);
  const mergeAbortRef = useRef(null);

  useEffect(() => {
    return () => {
      analyseAbortRef.current?.abort();
      mergeAbortRef.current?.abort();
    };
  }, []);

  function scrollToReviewResults() {
    if (typeof window === 'undefined' || typeof document === 'undefined') {
      return;
    }
    window.requestAnimationFrame(() => {
      const reviewEl = document.getElementById('review');
      if (!reviewEl) return;
      const prefersReduced =
        window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches ?? false;
      reviewEl.scrollIntoView({
        behavior: prefersReduced ? 'auto' : 'smooth',
        block: 'start',
      });
    });
  }

  function applyReviewedItems(nextItems) {
    setAnalysisItems(nextItems);
    setDraftBriefText(buildDraftBrief(nextItems));
    setChecklistItems(buildDeliverablesChecklist(nextItems));
    setClientQuestions(buildClientQuestions(nextItems));
  }

  function cancelInFlightAnalysis() {
    if (analyseAbortRef.current || analyseInFlightRef.current) {
      analyseRequestIdRef.current += 1;
      analyseAbortRef.current?.abort();
      analyseAbortRef.current = null;
      analyseInFlightRef.current = false;
      setIsLoading(false);
    }
  }

  function cancelInFlightMerge() {
    if (mergeAbortRef.current || mergeInFlightRef.current) {
      mergeRequestIdRef.current += 1;
      mergeAbortRef.current?.abort();
      mergeAbortRef.current = null;
      mergeInFlightRef.current = false;
      setIsMerging(false);
    }
  }

  function handleRequestChange(nextValue) {
    cancelInFlightAnalysis();
    setRequestText(nextValue);
    if (validationError) setValidationError('');
    if (apiError) setApiError('');
  }

  function handleSelectExample(exampleText) {
    cancelInFlightAnalysis();
    setRequestText(exampleText);
    if (validationError) setValidationError('');
    if (apiError) setApiError('');
  }

  function handleReplyChange(nextValue) {
    cancelInFlightMerge();
    setReplyText(nextValue);
    if (replyValidationError) setReplyValidationError('');
    if (mergeApiError) setMergeApiError('');
  }

  async function runAnalysis() {
    if (analyseInFlightRef.current || mergeInFlightRef.current) {
      return;
    }

    const error = validateClientRequest(requestText);
    if (error) {
      setValidationError(error);
      setApiError('');
      return;
    }

    const submittedText = normalizePastedText(requestText);
    if (submittedText !== requestText) {
      setRequestText(submittedText);
    }

    const requestId = analyseRequestIdRef.current + 1;
    analyseRequestIdRef.current = requestId;
    analyseInFlightRef.current = true;

    const controller = new AbortController();
    let timedOut = false;
    const timeoutId = setTimeout(() => {
      timedOut = true;
      controller.abort();
    }, CLIENT_FETCH_TIMEOUT_MS);
    analyseAbortRef.current = controller;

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
        signal: controller.signal,
      });

      if (requestId !== analyseRequestIdRef.current) {
        return;
      }

      let payload = null;
      try {
        payload = await response.json();
      } catch {
        payload = null;
      }

      if (requestId !== analyseRequestIdRef.current) {
        return;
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
      setHasEditedOutput(false);
      setHasSharedOrExported(false);
      applyReviewedItems(reviewedItems);
      scrollToReviewResults();
    } catch (errorObj) {
      if (requestId !== analyseRequestIdRef.current) {
        return;
      }
      if (timedOut) {
        setApiError(
          'The request timed out after 60 seconds. Please check your connection and try again.'
        );
      } else if (errorObj?.name !== 'AbortError') {
        setApiError(
          'Could not reach /api/analyse. Make sure the server is running and try again.'
        );
      }
    } finally {
      clearTimeout(timeoutId);
      if (requestId === analyseRequestIdRef.current) {
        analyseAbortRef.current = null;
        analyseInFlightRef.current = false;
        setIsLoading(false);
      }
    }
  }

  function handleSubmit(event) {
    event.preventDefault();
    runAnalysis();
  }

  async function runMerge() {
    if (
      analyseInFlightRef.current ||
      mergeInFlightRef.current ||
      !Array.isArray(analysisItems)
    ) {
      return;
    }

    const error = validateClientReply(replyText);
    if (error) {
      setReplyValidationError(error);
      setMergeApiError('');
      return;
    }

    const submittedReply = normalizePastedText(replyText);
    if (submittedReply !== replyText) {
      setReplyText(submittedReply);
    }

    const requestId = mergeRequestIdRef.current + 1;
    mergeRequestIdRef.current = requestId;
    mergeInFlightRef.current = true;

    const controller = new AbortController();
    let timedOut = false;
    const timeoutId = setTimeout(() => {
      timedOut = true;
      controller.abort();
    }, CLIENT_FETCH_TIMEOUT_MS);
    mergeAbortRef.current = controller;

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
        signal: controller.signal,
      });

      if (requestId !== mergeRequestIdRef.current) {
        return;
      }

      let payload = null;
      try {
        payload = await response.json();
      } catch {
        payload = null;
      }

      if (requestId !== mergeRequestIdRef.current) {
        return;
      }

      if (!response.ok) {
        const message =
          typeof payload?.error === 'string' && payload.error.trim()
            ? payload.error
            : 'Unable to merge the client reply right now. Please try again.';
        setMergeApiError(message);
        return;
      }

      const combinedText = `${analysedText}\n\n${submittedReply}`;
      const { items: validatedItems, correctedCount: verifiedCorrections } =
        validateItems(combinedText, payload?.items);

      const replyMatches = detectVagueTerms(submittedReply);
      const nextItems = mergeVagueTerms(validatedItems, submittedReply);
      const { summaryText } = summarizeMergeChanges(analysisItems, nextItems);

      setMergedReplyText(submittedReply);
      setReplyVagueMatches(replyMatches);
      setCorrectedCount(verifiedCorrections);
      setMergeStatusMessage(summaryText);
      setHasEditedOutput(true);
      applyReviewedItems(nextItems);
    } catch (errorObj) {
      if (requestId !== mergeRequestIdRef.current) {
        return;
      }
      if (timedOut) {
        setMergeApiError(
          'Merging the reply timed out after 60 seconds. Please try again.'
        );
      } else if (errorObj?.name !== 'AbortError') {
        setMergeApiError(
          'Could not reach /api/merge. Make sure the server is running and try again.'
        );
      }
    } finally {
      clearTimeout(timeoutId);
      if (requestId === mergeRequestIdRef.current) {
        mergeAbortRef.current = null;
        mergeInFlightRef.current = false;
        setIsMerging(false);
      }
    }
  }

  function handleMergeSubmit(event) {
    event.preventDefault();
    runMerge();
  }

  function handleDraftBriefChange(nextText) {
    setHasEditedOutput(true);
    setDraftBriefText(nextText);
  }

  function handleToggleChecklistItem(id) {
    setHasEditedOutput(true);
    setChecklistItems((prev) =>
      prev.map((item) =>
        item.id === id ? { ...item, checked: !item.checked } : item
      )
    );
  }

  function handleChangeChecklistText(id, nextText) {
    setHasEditedOutput(true);
    setChecklistItems((prev) =>
      prev.map((item) => (item.id === id ? { ...item, text: nextText } : item))
    );
  }

  function handleAddChecklistItem() {
    setHasEditedOutput(true);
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
    setHasEditedOutput(true);
    setChecklistItems((prev) => prev.filter((item) => item.id !== id));
  }

  function handleChangeQuestionText(id, nextText) {
    setHasEditedOutput(true);
    setClientQuestions((prev) =>
      prev.map((question) =>
        question.id === id ? { ...question, text: nextText } : question
      )
    );
  }

  function handleMarkSharedOrExported() {
    setHasSharedOrExported(true);
  }

  const hasResults = Array.isArray(analysisItems);
  const currentStep = !hasResults
    ? 1
    : hasSharedOrExported
      ? 4
      : hasEditedOutput
        ? 3
        : 2;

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
          <StepGuide currentStep={currentStep} />
          <RequestForm
            requestText={requestText}
            onRequestChange={handleRequestChange}
            onSelectExample={handleSelectExample}
            onSubmit={handleSubmit}
            onRetry={runAnalysis}
            validationError={validationError}
            apiError={apiError}
            isLoading={isLoading}
            isMerging={isMerging}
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
            onRetryMerge={runMerge}
            replyValidationError={replyValidationError}
            mergeApiError={mergeApiError}
            mergeStatusMessage={mergeStatusMessage}
            isMerging={isMerging}
            draftBriefText={draftBriefText}
            onDraftBriefChange={handleDraftBriefChange}
            checklistItems={checklistItems}
            onToggleChecklistItem={handleToggleChecklistItem}
            onChangeChecklistText={handleChangeChecklistText}
            onAddChecklistItem={handleAddChecklistItem}
            onRemoveChecklistItem={handleRemoveChecklistItem}
            clientQuestions={clientQuestions}
            onChangeQuestionText={handleChangeQuestionText}
            onSharedOrExported={handleMarkSharedOrExported}
            isLoading={isLoading}
            errorMessage={activeError}
          />
        </div>
      </main>

      <footer className="site-footer">
        <div className="container">
          <section className="card about-card" aria-labelledby="about-heading">
            <h2 id="about-heading" className="about-title">
              How BriefReady works &amp; privacy
            </h2>
            <p className="about-text">
              BriefReady checks a client&apos;s request for confirmed facts, vague words, and missing details, then builds an editable brief, checklist, and client questions strictly from confirmed points without inventing requirements.
            </p>
            <p className="about-privacy">
              <strong>Privacy:</strong> Requests are never stored in your browser or on any server. Each refresh starts clean.
            </p>
          </section>
        </div>
      </footer>
    </div>
  );
}

export default App;
