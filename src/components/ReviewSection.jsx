import { REQUEST_STATUSES } from '../lib/constants.js';

function renderHighlightedText(text, vagueMatches) {
  if (!text) {
    return null;
  }

  if (!Array.isArray(vagueMatches) || vagueMatches.length === 0) {
    return text;
  }

  const segments = [];
  let cursor = 0;

  vagueMatches.forEach((match, index) => {
    if (match.start > cursor) {
      segments.push(text.slice(cursor, match.start));
    }
    segments.push(
      <mark
        key={`vague-mark-${match.start}-${index}`}
        className="vague-highlight"
        title={`Unclear: ${match.reason}`}
      >
        {text.slice(match.start, match.end)}
      </mark>
    );
    cursor = match.end;
  });

  if (cursor < text.length) {
    segments.push(text.slice(cursor));
  }

  return segments;
}

export function ReviewSection({
  items,
  originalText,
  vagueMatches,
  correctedCount,
  isLoading,
  errorMessage,
}) {
  const hasResults = Array.isArray(items);
  const totalCount = hasResults ? items.length : 0;

  const badgeText = isLoading
    ? 'Analysing…'
    : hasResults
      ? `${totalCount} ${totalCount === 1 ? 'point' : 'points'}`
      : 'Empty';

  const badgeLabel = isLoading
    ? 'Status: Analysing request'
    : hasResults
      ? `Status: ${totalCount} review points`
      : 'Status: Pending analysis';

  return (
    <section
      id="review"
      className="card output-section"
      aria-labelledby="review-heading"
      aria-busy={isLoading ? 'true' : 'false'}
    >
      <div className="section-header">
        <h2 id="review-heading" className="section-title">
          Review
        </h2>
        <span className="section-badge" aria-label={badgeLabel}>
          {badgeText}
        </span>
      </div>

      <div className="status-legend" aria-label="Review status categories">
        {REQUEST_STATUSES.map((status) => (
          <span
            key={status.key}
            className={`status-tag status-tag--${status.key}`}
            title={status.description}
          >
            <span className="status-symbol" aria-hidden="true">
              {status.symbol}
            </span>
            <span>{status.label}</span>
          </span>
        ))}
      </div>

      {isLoading && (
        <div className="placeholder-box" role="status" aria-live="polite">
          <p className="placeholder-empty">
            Analysing request and checking for vague or unverified details…
          </p>
        </div>
      )}

      {!isLoading && !hasResults && errorMessage && (
        <div className="placeholder-box placeholder-box--error" role="status">
          <p className="placeholder-empty">
            Review could not be generated because the request failed. Please try again.
          </p>
        </div>
      )}

      {!isLoading && !hasResults && !errorMessage && (
        <ul className="placeholder-list" aria-label="Review points">
          <li className="placeholder-empty">
            No review points yet. Confirmed, unclear, and missing details will appear here after analysis.
          </li>
        </ul>
      )}

      {!isLoading && hasResults && (
        <>
          {correctedCount > 0 && (
            <p className="feedback-message feedback-message--info review-correction-note" role="status">
              <span aria-hidden="true">! </span>
              {correctedCount}{' '}
              {correctedCount === 1 ? 'item had an' : 'items had'} unverified or invalid quote and{' '}
              {correctedCount === 1 ? 'was' : 'were'} corrected to avoid inventing requirements.
            </p>
          )}

          <div className="review-split">
            <aside className="original-request-panel" aria-labelledby="original-request-heading">
              <div className="original-request-header">
                <h3 id="original-request-heading" className="original-request-title">
                  Original request
                </h3>
                {Array.isArray(vagueMatches) && vagueMatches.length > 0 && (
                  <span className="vague-count-badge">
                    <span aria-hidden="true">? </span>
                    {vagueMatches.length} vague {vagueMatches.length === 1 ? 'phrase' : 'phrases'}
                  </span>
                )}
              </div>

              <div className="original-request-body">
                {renderHighlightedText(originalText, vagueMatches)}
              </div>

              {Array.isArray(vagueMatches) && vagueMatches.length > 0 && (
                <p className="original-request-hint">
                  Dashed yellow highlights mark ambiguous English, Hindi, or Hinglish phrases detected in the request.
                </p>
              )}
            </aside>

            <div className="review-groups">
              {REQUEST_STATUSES.map((status) => {
                const groupItems = items.filter((item) => item.category === status.key);
                const headingId = `review-group-${status.key}`;

                return (
                  <section
                    key={status.key}
                    className={`review-group review-group--${status.key}`}
                    aria-labelledby={headingId}
                  >
                    <div className="review-group-header">
                      <h3 id={headingId} className="review-group-title">
                        <span className={`status-tag status-tag--${status.key}`}>
                          <span className="status-symbol" aria-hidden="true">
                            {status.symbol}
                          </span>
                          <span>{status.label}</span>
                        </span>
                        <span className="review-group-count">({groupItems.length})</span>
                      </h3>
                      <p className="review-group-description">{status.description}</p>
                    </div>

                    {groupItems.length === 0 ? (
                      <p className="review-group-empty">
                        No {status.label.toLowerCase()} items identified in this request.
                      </p>
                    ) : (
                      <ul className="review-list" aria-label={`${status.label} review points`}>
                        {groupItems.map((item) => (
                          <li key={`${status.key}-${item.id}`} className="review-item">
                            <div className="review-item-head">
                              <span className="review-topic">{item.topic}</span>
                            </div>
                            <p className="review-summary">{item.summary}</p>
                            {item.quote && (
                              <p className="review-quote">
                                <span className="review-field-label">Quoted: </span>
                                <q>{item.quote}</q>
                              </p>
                            )}
                            <p className="review-note">
                              <span className="review-field-label">Note: </span>
                              {item.note}
                            </p>
                          </li>
                        ))}
                      </ul>
                    )}
                  </section>
                );
              })}
            </div>
          </div>
        </>
      )}
    </section>
  );
}
