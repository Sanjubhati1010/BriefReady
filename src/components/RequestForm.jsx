import { getCharacterCountInfo } from '../lib/requestUtils.js';

export function RequestForm({
  requestText,
  onRequestChange,
  onUseExample,
  onSubmit,
  validationError,
  apiError,
  isLoading,
}) {
  const { count, max, isNearLimit, isAtLimit } = getCharacterCountInfo(requestText);
  const activeError = validationError || apiError;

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

      <form onSubmit={onSubmit} noValidate aria-busy={isLoading ? 'true' : 'false'}>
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
          readOnly={isLoading}
        />

        <p id="request-notice" className="privacy-notice">
          Do not paste sensitive personal data. Requests are not stored.
        </p>

        {activeError && (
          <p className="feedback-message feedback-message--error" role="alert">
            <span aria-hidden="true">! </span>
            {activeError}
          </p>
        )}

        {isLoading && (
          <p
            className="feedback-message feedback-message--info loading-banner"
            role="status"
            aria-live="polite"
          >
            <span className="spinner" aria-hidden="true" />
            <span>Analysing your request…</span>
          </p>
        )}

        <div className="form-actions">
          <button
            type="submit"
            className="primary-button button-with-spinner"
            disabled={isLoading}
            aria-busy={isLoading ? 'true' : 'false'}
          >
            {isLoading ? (
              <>
                <span className="spinner spinner--light" aria-hidden="true" />
                <span>Analysing your request…</span>
              </>
            ) : (
              'Analyse request'
            )}
          </button>

          <button
            type="button"
            className="secondary-button example-button"
            onClick={onUseExample}
            disabled={isLoading}
          >
            Try an example
          </button>
        </div>
      </form>
    </section>
  );
}
