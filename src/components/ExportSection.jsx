import { useEffect, useState } from 'react';
import {
  buildExportMarkdown,
  buildExportPlainText,
  downloadTextFile,
  formatExportDate,
} from '../lib/exportUtils.js';
import { copyTextToClipboard } from '../lib/requestUtils.js';

export function ExportSection({
  draftBriefText,
  checklistItems,
  clientQuestions,
  originalRequest,
  clientReply,
}) {
  const [copiedMarkdown, setCopiedMarkdown] = useState(false);
  const [copyError, setCopyError] = useState('');

  useEffect(() => {
    if (!copiedMarkdown) return;
    const timer = setTimeout(() => setCopiedMarkdown(false), 2500);
    return () => clearTimeout(timer);
  }, [copiedMarkdown]);

  const exportInput = {
    draftBriefText,
    checklistItems,
    clientQuestions,
    originalRequest,
    clientReply,
    date: new Date(),
  };

  function handleDownloadTxt() {
    const dateStamp = formatExportDate(exportInput.date);
    const content = buildExportPlainText(exportInput);
    downloadTextFile(`briefready-brief-${dateStamp}.txt`, content, 'text/plain;charset=utf-8');
  }

  function handleDownloadMd() {
    const dateStamp = formatExportDate(exportInput.date);
    const content = buildExportMarkdown(exportInput);
    downloadTextFile(`briefready-brief-${dateStamp}.md`, content, 'text/markdown;charset=utf-8');
  }

  async function handleCopyMarkdown() {
    const content = buildExportMarkdown(exportInput);
    try {
      const ok = await copyTextToClipboard(content);
      if (ok) {
        setCopiedMarkdown(true);
        setCopyError('');
      } else {
        setCopyError('Could not copy Markdown automatically. Try downloading .md instead.');
      }
    } catch {
      setCopyError('Clipboard access was blocked. Try downloading .md instead.');
    }
  }

  return (
    <section id="export-brief" className="card output-section" aria-labelledby="export-heading">
      <div className="section-header">
        <div className="section-title-group">
          <h2 id="export-heading" className="section-title">
            Export
          </h2>
          <span className="section-badge">Brief + Checklist + Questions</span>
        </div>
      </div>

      <p className="helper-label">
        Export your edited draft brief, deliverables checklist, and open client questions together with today&apos;s date and the original request.
      </p>

      <div className="export-actions">
        <button type="button" className="secondary-button" onClick={handleDownloadTxt}>
          Download as .txt
        </button>
        <button type="button" className="secondary-button" onClick={handleDownloadMd}>
          Download as .md
        </button>
        <button type="button" className="primary-button" onClick={handleCopyMarkdown}>
          Copy as Markdown
        </button>
        {copiedMarkdown && (
          <span className="copy-confirmation" role="status" aria-live="polite">
            ✓ Copied
          </span>
        )}
      </div>

      {copyError && (
        <p className="feedback-message feedback-message--error" role="alert">
          {copyError}
        </p>
      )}
    </section>
  );
}
