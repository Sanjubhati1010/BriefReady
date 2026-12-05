import { getCharacterCountInfo } from '../lib/requestUtils.js';

export function ClientReplyForm({
  replyText,
  onReplyChange,
  onSubmit,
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
          readOnly={isBusy}
          aria-invalid={validationError ? 'true' : 'false'}
        />

        {activeError && (
          <p className="feedback-message feedback-message--error" role="alert">
            <span aria-hidden="true">! </span>
            {activeError}
          </p>
        )}

        {isMerging && (
          <p className="feedback-message feedback-message--info" role="status" aria-live="polite">
            <span aria-hidden="true">… </span>
            Merging client reply into the brief without inventing details…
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
            className="primary-button"
            disabled={isBusy}
            aria-busy={isMerging ? 'true' : 'false'}
          >
            {isMerging ? 'Updating brief…' : 'Update brief'}
          </button>
        </div>
      </form>
    </section>
  );
}
