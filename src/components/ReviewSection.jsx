import { REQUEST_STATUSES } from '../lib/constants.js';

export function ReviewSection({ items, isLoading }) {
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

      {!isLoading && !hasResults && (
        <ul className="placeholder-list" aria-label="Review points">
          <li className="placeholder-empty">
            No review points yet. Confirmed, unclear, and missing details will appear here after analysis.
          </li>
        </ul>
      )}

      {!isLoading && hasResults && (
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
                        {item.quote ? (
                          <p className="review-quote">
                            <span className="review-field-label">Quoted: </span>
                            <q>{item.quote}</q>
                          </p>
                        ) : (
                          <p className="review-quote review-quote--none">
                            <span className="review-field-label">Quoted: </span>
                            None (not stated in request)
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
      )}
    </section>
  );
}
