import { useEffect, useState } from 'react';
import { formatQuestionsForCopy } from '../lib/briefGenerators.js';
import { copyTextToClipboard } from '../lib/requestUtils.js';

export function QuestionsSection({
  questions,
  onQuestionChange,
  onCopied,
  isLoading,
  hasResults,
  errorMessage,
}) {
  const [copied, setCopied] = useState(false);
  const [copyError, setCopyError] = useState('');

  useEffect(() => {
    if (!copied) return;
    const timer = setTimeout(() => setCopied(false), 2500);
    return () => clearTimeout(timer);
  }, [copied]);

  async function handleCopy() {
    const formatted = formatQuestionsForCopy(questions);
    if (!formatted) return;

    try {
      const ok = await copyTextToClipboard(formatted);
      if (ok) {
        setCopied(true);
        setCopyError('');
        onCopied?.();
      } else {
        setCopyError('Could not copy automatically. Please copy manually.');
      }
    } catch {
      setCopyError('Clipboard access was blocked. Please copy manually.');
    }
  }

  const count = Array.isArray(questions) ? questions.length : 0;
  const badgeText = isLoading
    ? 'Analysing…'
    : hasResults
      ? `${count} ${count === 1 ? 'question' : 'questions'}`
      : 'Empty';

  return (
    <section
      id="questions-for-client"
      className="card output-section"
      aria-labelledby="questions-for-client-heading"
      aria-busy={isLoading ? 'true' : 'false'}
    >
      <div className="section-header">
        <div className="section-title-group">
          <h2 id="questions-for-client-heading" className="section-title">
            Questions for the client
          </h2>
          <span className="section-badge">{badgeText}</span>
        </div>

        {hasResults && !isLoading && count > 0 && (
          <div className="section-actions">
            <button type="button" className="secondary-button" onClick={handleCopy}>
              Copy questions
            </button>
            {copied && (
              <span className="copy-confirmation" role="status" aria-live="polite">
                ✓ Copied
              </span>
            )}
          </div>
        )}
      </div>

      <p className="section-helper">
        Shows polite, prioritised follow-up questions for every Unclear or Missing detail. Edit any question, then copy or use <strong>Create message</strong> below.
      </p>

      {isLoading && (
        <div className="placeholder-box" role="status" aria-live="polite">
          <p className="placeholder-empty">Generating prioritised client questions…</p>
        </div>
      )}

      {!isLoading && !hasResults && errorMessage && (
        <div className="placeholder-box placeholder-box--error" role="status">
          <p className="placeholder-empty">
            Client questions could not be generated because the analysis failed.
          </p>
        </div>
      )}

      {!isLoading && !hasResults && !errorMessage && (
        <div className="placeholder-box">
          <p className="placeholder-empty">
            No client questions yet. Prioritised questions for unclear or missing items will appear here.
          </p>
        </div>
      )}

      {!isLoading && hasResults && count === 0 && (
        <div className="placeholder-box">
          <p className="placeholder-empty">
            No unclear or missing items were found — no follow-up questions needed.
          </p>
        </div>
      )}

      {!isLoading && hasResults && count > 0 && (
        <div className="editable-section-body section-reveal">
          <p className="helper-label">
            Ordered by priority (1 = Scope &amp; features, 2 = Timeline, 3 = Content, 4 = Budget, 5 = Style, 6 = Definition of done). Edit any question before copying:
          </p>
          <ol className="questions-list">
            {questions.map((question, index) => (
              <li key={question.id} className="question-item">
                <div className="question-meta">
                  <span className="priority-badge">
                    Priority {question.priority}
                  </span>
                  <span className="priority-label">{question.priorityLabel}</span>
                  <span className="question-topic">Topic: {question.topic}</span>
                </div>
                <textarea
                  className="question-textarea"
                  rows={2}
                  value={question.text}
                  onChange={(event) => onQuestionChange(question.id, event.target.value)}
                  aria-label={`Question ${index + 1}, Priority ${question.priority} (${question.priorityLabel})`}
                />
              </li>
            ))}
          </ol>
          {copyError && (
            <p className="feedback-message feedback-message--error" role="alert">
              {copyError}
            </p>
          )}
        </div>
      )}
    </section>
  );
}
