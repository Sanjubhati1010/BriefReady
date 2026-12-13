import { EXAMPLE_REQUESTS } from '../lib/constants.js';
import { getCharacterCountInfo } from '../lib/requestUtils.js';

export function RequestForm({
  requestText,
  onRequestChange,
  onSelectExample,
  onSubmit,
  onRetry,
  validationError,
  apiError,
  isLoading,
  isMerging,
}) {
  const { count, max, isNearLimit, isAtLimit } = getCharacterCountInfo(requestText);
  const activeError = validationError || apiError;
  const isBusy = isLoading || isMerging;

  const counterStatusLabel = isAtLimit
    ? 'Character limit reached'
    : isNearLimit
      ? 'Approaching character limit'
      : '';

  return (
    <section
      id="request-section"
      className="card request-section"
      aria-labelledby="request-heading"
    >
      <h2 id="request-heading" className="section-title">
        1. Paste the client request
      </h2>
      <p className="section-helper">
        Paste an email, WhatsApp message, or project notes below, then click <strong>Analyse request</strong>.
      </p>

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
        />

        <p id="request-notice" className="privacy-notice">
          Do not paste sensitive personal data. Requests are not stored.
        </p>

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

        {isLoading && (
          <p
            className="feedback-message feedback-message--info loading-banner"
            role="status"
            aria-live="polite"
          >
            <span className="spinner" aria-hidden="true" />
            <span>
              Analysing your request… Retries automatically if busy (times out after 60s).
            </span>
          </p>
        )}

        <div className="form-actions">
          <button
            type="submit"
            className="primary-button button-with-spinner"
            disabled={isBusy}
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

          <div className="example-picker" role="group" aria-label="Try an example">
            <span className="example-picker-label">Try an example:</span>
            {EXAMPLE_REQUESTS.map((example) => (
              <button
                key={example.id}
                type="button"
                className="secondary-button example-button"
                onClick={() => onSelectExample(example.text)}
                disabled={isMerging}
              >
                {example.label}
              </button>
            ))}
          </div>
        </div>
      </form>
    </section>
  );
}
