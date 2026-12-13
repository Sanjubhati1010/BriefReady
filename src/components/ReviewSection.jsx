import { useEffect, useRef, useState } from 'react';
import { REQUEST_STATUSES } from '../lib/constants.js';
import {
  buildHighlightedSegments,
  findQuoteRangeInText,
} from '../lib/analysisUtils.js';

function HighlightedTextBlock({ text, vagueMatches, activeRange, activeRef }) {
  const segments = buildHighlightedSegments(text, vagueMatches, activeRange);

  return segments.map((segment) => {
    const classNames = [];
    if (segment.isVague) classNames.push('vague-highlight');
    if (segment.isSelected) classNames.push('selected-quote-highlight');

    if (classNames.length === 0) {
      return segment.text;
    }

    return (
      <mark
        key={`${segment.start}-${segment.end}`}
        ref={segment.isFirstSelected ? activeRef : undefined}
        className={classNames.join(' ')}
        title={segment.isVague ? `Unclear: ${segment.vagueReason}` : 'Selected quote'}
      >
        {segment.text}
      </mark>
    );
  });
}

export function ReviewSection({
  items,
  originalText,
  clientReply,
  vagueMatches,
  replyVagueMatches,
  correctedCount,
  isLoading,
  errorMessage,
}) {
  const [selectedKey, setSelectedKey] = useState(null);
  const selectedHighlightRef = useRef(null);

  const hasResults = Array.isArray(items);
  const totalCount = hasResults ? items.length : 0;

  useEffect(() => {
    setSelectedKey(null);
  }, [originalText, clientReply, items]);

  const selectedItem = hasResults
    ? items.find((item) => `${item.category}-${item.id}` === selectedKey) || null
    : null;

  const originalActiveRange = selectedItem?.quote
    ? findQuoteRangeInText(originalText, selectedItem.quote)
    : null;

  const replyActiveRange =
    selectedItem?.quote && !originalActiveRange && clientReply
      ? findQuoteRangeInText(clientReply, selectedItem.quote)
      : null;

  useEffect(() => {
    if (selectedKey && selectedHighlightRef.current) {
      selectedHighlightRef.current.scrollIntoView({
        behavior: 'smooth',
        block: 'center',
      });
    }
  }, [selectedKey, originalActiveRange?.start, replyActiveRange?.start]);

  function handleTogglePoint(item) {
    if (!item.quote) return;
    const itemKey = `${item.category}-${item.id}`;
    setSelectedKey((prev) => (prev === itemKey ? null : itemKey));
  }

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

      <p className="section-helper">
        Shows what is clear, vague, or missing in the request. Click any quoted point to highlight it in the original text, then edit the brief or send questions below.
      </p>

      <dl className="status-guide" aria-label="Explanation of review labels">
        {REQUEST_STATUSES.map((status) => (
          <div key={status.key} className="status-guide-item">
            <dt className={`status-tag status-tag--${status.key}`}>
              <span className="status-symbol" aria-hidden="true">
                {status.symbol}
              </span>
              <span>{status.label}</span>
            </dt>
            <dd className="status-guide-desc">{status.description}</dd>
          </div>
        ))}
      </dl>

      {isLoading && (
        <div className="placeholder-box loading-banner" role="status" aria-live="polite">
          <span className="spinner" aria-hidden="true" />
          <p className="placeholder-empty">
            Analysing your request… (automatic timeout after 60s)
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
        <div className="section-reveal">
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
                <HighlightedTextBlock
                  text={originalText}
                  vagueMatches={vagueMatches}
                  activeRange={originalActiveRange}
                  activeRef={selectedHighlightRef}
                />
              </div>

              {clientReply && (
                <div className="merged-reply-preview">
                  <h4 className="merged-reply-title">Client&apos;s reply</h4>
                  <div className="original-request-body">
                    <HighlightedTextBlock
                      text={clientReply}
                      vagueMatches={replyVagueMatches}
                      activeRange={replyActiveRange}
                      activeRef={selectedHighlightRef}
                    />
                  </div>
                </div>
              )}

              <p className="original-request-hint">
                Click any quoted review point to highlight it in the text. Dashed yellow highlights mark vague phrases.
              </p>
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
                        {groupItems.map((item) => {
                          const itemKey = `${status.key}-${item.id}`;
                          const isSelected = selectedKey === itemKey;
                          const isClickable = Boolean(item.quote);

                          const content = (
                            <>
                              <div className="review-item-head">
                                <span className="review-topic">{item.topic}</span>
                                {isClickable && (
                                  <span className="review-highlight-hint">
                                    {isSelected ? 'Highlighted (click to clear)' : 'Highlight quote'}
                                  </span>
                                )}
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
                            </>
                          );

                          return (
                            <li
                              key={itemKey}
                              className={`review-item${isSelected ? ' review-item--selected' : ''}`}
                            >
                              {isClickable ? (
                                <button
                                  type="button"
                                  className="review-item-button"
                                  aria-pressed={isSelected}
                                  onClick={() => handleTogglePoint(item)}
                                >
                                  {content}
                                </button>
                              ) : (
                                <div className="review-item-static">{content}</div>
                              )}
                            </li>
                          );
                        })}
                      </ul>
                    )}
                  </section>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
