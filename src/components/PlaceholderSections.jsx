import { PLACEHOLDER_SECTIONS, REQUEST_STATUSES } from '../lib/constants.js';

export function PlaceholderSections() {
  return (
    <div className="results-stack" aria-label="Analysis output sections">
      {PLACEHOLDER_SECTIONS.map((section) => (
        <section
          key={section.id}
          id={section.id}
          className="card output-section"
          aria-labelledby={`${section.id}-heading`}
        >
          <div className="section-header">
            <h2 id={`${section.id}-heading`} className="section-title">
              {section.title}
            </h2>
            <span className="section-badge" aria-label="Status: Pending analysis">
              Empty
            </span>
          </div>

          {section.id === 'review' && (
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
          )}

          {section.type === 'list' ? (
            <ul className="placeholder-list" aria-label={`${section.title} points`}>
              <li className="placeholder-empty">{section.emptyText}</li>
            </ul>
          ) : (
            <div className="placeholder-box">
              <p className="placeholder-empty">{section.emptyText}</p>
            </div>
          )}
        </section>
      ))}
    </div>
  );
}
