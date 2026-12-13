import { getCharacterCountInfo } from '../lib/requestUtils.js';

export function ClientReplyForm({
  replyText,
  onReplyChange,
  onSubmit,
  onRetry,
  validationError,
  apiError,
  statusMessage,
  isMerging,
  isAnalysing,
}) {
  const { count, max } = getCharacterCountInfo(replyText);
  const activeError = validationError || apiError;
  const isBusy = isMerging || isAnalysing;

  return (
    <section className="card output-section" aria-labelledby="reply-merge-heading">
      <div className="section-header">
        <div className="section-title-group">
          <h2 id="reply-merge-heading" className="section-title">
            Merge the client&apos;s reply
          </h2>
          <span className="section-badge">Follow-up</span>
        </div>
        <span className="char-counter">
          {count} / {max} characters
        </span>
      </div>

      <p className="section-helper">
        Got answers from your client? Paste their reply below and click <strong>Update brief</strong> to move answered points into Confirmed.
      </p>

      <form onSubmit={onSubmit} noValidate aria-busy={isMerging ? 'true' : 'false'}>
        <label htmlFor="client-reply" className="helper-label reply-label">
          Paste the client&apos;s reply
        </label>

        <textarea
          id="client-reply"
          name="clientReply"
          className="request-textarea reply-textarea"
          rows={4}
          maxLength={max}
          value={replyText}
          onChange={(event) => onReplyChange(event.target.value)}
          placeholder="Paste the client's answers to your questions (e.g. target date, pages, budget, reference links)..."
          aria-invalid={validationError ? 'true' : 'false'}
        />

        {activeError && (
          <div className="feedback-message feedback-message--error feedback-with-action" role="alert">
            <span>
              <span aria-hidden="true">! </span>
              {activeError}
            </span>
            {apiError && typeof onRetry === 'function' && (
              <button
                type="button"
                className="secondary-button retry-button"
                onClick={onRetry}
                disabled={isBusy}
              >
                Try again
              </button>
            )}
          </div>
        )}

        {isMerging && (
          <p
            className="feedback-message feedback-message--info loading-banner"
            role="status"
            aria-live="polite"
          >
            <span className="spinner" aria-hidden="true" />
            <span>
              Updating brief… Retries automatically if busy (times out after 60s).
            </span>
          </p>
        )}

        {!isMerging && !activeError && statusMessage && (
          <p className="feedback-message feedback-message--success" role="status" aria-live="polite">
            <span aria-hidden="true">✓ </span>
            {statusMessage}
          </p>
        )}

        <div className="form-actions">
          <button
            type="submit"
            className="primary-button button-with-spinner"
            disabled={isBusy}
            aria-busy={isMerging ? 'true' : 'false'}
          >
            {isMerging ? (
              <>
                <span className="spinner spinner--light" aria-hidden="true" />
                <span>Updating brief…</span>
              </>
            ) : (
              'Update brief'
            )}
          </button>
        </div>
      </form>
    </section>
  );
}
