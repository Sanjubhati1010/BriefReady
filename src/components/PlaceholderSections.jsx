import { PLACEHOLDER_SECTIONS } from '../lib/constants.js';
import { ReviewSection } from './ReviewSection.jsx';

export function PlaceholderSections({ analysisItems, isLoading }) {
  const remainingSections = PLACEHOLDER_SECTIONS.filter(
    (section) => section.id !== 'review'
  );

  return (
    <div className="results-stack" aria-label="Analysis output sections">
      <ReviewSection items={analysisItems} isLoading={isLoading} />

      {remainingSections.map((section) => (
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

          <div className="placeholder-box">
            <p className="placeholder-empty">{section.emptyText}</p>
          </div>
        </section>
      ))}
    </div>
  );
}
