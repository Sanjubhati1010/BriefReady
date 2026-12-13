import { useEffect, useState } from 'react';
import { copyTextToClipboard } from '../lib/requestUtils.js';

export function DraftBriefSection({
  briefText,
  onChange,
  onCopied,
  isLoading,
  hasResults,
  errorMessage,
}) {
  const [copied, setCopied] = useState(false);
  const [copyError, setCopyError] = useState('');

  useEffect(() => {
    if (!copied) return;
    const timer = setTimeout(() => setCopied(false), 2500);
    return () => clearTimeout(timer);
  }, [copied]);

  async function handleCopy() {
    if (!briefText) return;
    try {
      const ok = await copyTextToClipboard(briefText);
      if (ok) {
        setCopied(true);
        setCopyError('');
        onCopied?.();
      } else {
        setCopyError('Could not copy automatically. Please select and copy manually.');
      }
    } catch {
      setCopyError('Clipboard access was blocked. Please select and copy manually.');
    }
  }

  const badgeText = isLoading ? 'Analysing…' : hasResults ? 'Editable' : 'Empty';

  return (
    <section
      id="draft-brief"
      className="card output-section"
      aria-labelledby="draft-brief-heading"
      aria-busy={isLoading ? 'true' : 'false'}
    >
      <div className="section-header">
        <div className="section-title-group">
          <h2 id="draft-brief-heading" className="section-title">
            Draft brief
          </h2>
          <span className="section-badge">{badgeText}</span>
        </div>

        {hasResults && !isLoading && (
          <div className="section-actions">
            <button
              type="button"
              className="secondary-button"
              onClick={handleCopy}
              disabled={!briefText.trim()}
            >
              Copy brief
            </button>
            {copied && (
              <span className="copy-confirmation" role="status" aria-live="polite">
                ✓ Copied
              </span>
            )}
          </div>
        )}
      </div>

      <p className="section-helper">
        Shows an editable summary built strictly from Confirmed details (unresolved parts stay &ldquo;To be confirmed&rdquo;). Edit any wording, then copy or export below.
      </p>

      {isLoading && (
        <div className="placeholder-box" role="status" aria-live="polite">
          <p className="placeholder-empty">Building draft brief from confirmed details…</p>
        </div>
      )}

      {!isLoading && !hasResults && errorMessage && (
        <div className="placeholder-box placeholder-box--error" role="status">
          <p className="placeholder-empty">
            Draft brief could not be generated because the analysis failed. Fix the issue above and try again.
          </p>
        </div>
      )}

      {!isLoading && !hasResults && !errorMessage && (
        <div className="placeholder-box">
          <p className="placeholder-empty">
            No draft brief yet. An editable summary built strictly from confirmed request details will appear here.
          </p>
        </div>
      )}

      {!isLoading && hasResults && (
        <div className="editable-section-body section-reveal">
          <label htmlFor="draft-brief-editor" className="helper-label">
            Only confirmed items are filled in. Everything else stays &ldquo;To be confirmed&rdquo;. Edit freely before copying:
          </label>
          <textarea
            id="draft-brief-editor"
            className="brief-textarea"
            rows={18}
            value={briefText}
            onChange={(event) => onChange(event.target.value)}
          />
          {copyError && (
            <p className="feedback-message feedback-message--error" role="alert">
              {copyError}
            </p>
          )}
        </div>
      )}
    </section>
  );
}
