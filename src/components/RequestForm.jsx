import { getCharacterCountInfo } from '../lib/requestUtils.js';

export function RequestForm({
  requestText,
  onRequestChange,
  onSubmit,
  validationError,
  statusMessage,
}) {
  const { count, max, isNearLimit, isAtLimit } = getCharacterCountInfo(requestText);

  const counterStatusLabel = isAtLimit
    ? 'Character limit reached'
    : isNearLimit
      ? 'Approaching character limit'
      : '';

  return (
    <section className="card request-section" aria-labelledby="request-heading">
      <h2 id="request-heading" className="visually-hidden">
        Client project request input
      </h2>

      <form onSubmit={onSubmit} noValidate>
        <div className="field-header">
          <label htmlFor="client-request" className="field-label">
            Client request
          </label>
          <span
            id="request-counter"
            className={`char-counter${isAtLimit ? ' char-counter--limit' : isNearLimit ? ' char-counter--near' : ''}`}
            aria-live="polite"
          >
            {count} / {max} characters
            {counterStatusLabel ? ` (${counterStatusLabel})` : ''}
          </span>
        </div>

        <textarea
          id="client-request"
          name="clientRequest"
          className="request-textarea"
          rows={9}
          maxLength={max}
          value={requestText}
          onChange={(event) => onRequestChange(event.target.value)}
          placeholder="Paste the client's email, message, or project notes here..."
          aria-describedby="request-notice request-counter"
          aria-invalid={validationError ? 'true' : 'false'}
        />

        <p id="request-notice" className="privacy-notice">
          Do not paste sensitive personal data. Requests are not stored.
        </p>

        {validationError && (
          <p className="feedback-message feedback-message--error" role="alert">
            <span aria-hidden="true">! </span>
            {validationError}
          </p>
        )}

        {!validationError && statusMessage && (
          <p className="feedback-message feedback-message--info" role="status" aria-live="polite">
            <span aria-hidden="true">i </span>
            {statusMessage}
          </p>
        )}

        <div className="form-actions">
          <button type="submit" className="primary-button">
            Analyse request
          </button>
        </div>
      </form>
    </section>
  );
}
