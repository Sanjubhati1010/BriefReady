import { useEffect, useState } from 'react';
import {
  buildExportMarkdown,
  buildExportPlainText,
  downloadTextFile,
  formatExportDate,
} from '../lib/exportUtils.js';
import {
  exportBriefAsDocx,
  exportBriefAsPdf,
} from '../lib/documentExporters.js';
import { copyTextToClipboard } from '../lib/requestUtils.js';

export function ExportSection({
  draftBriefText,
  checklistItems,
  clientQuestions,
  originalRequest,
  clientReply,
  hasResults,
  isBusy,
  onExported,
}) {
  const [copiedMarkdown, setCopiedMarkdown] = useState(false);
  const [downloadStatus, setDownloadStatus] = useState('');
  const [isExportingPdf, setIsExportingPdf] = useState(false);
  const [isExportingDocx, setIsExportingDocx] = useState(false);
  const [exportError, setExportError] = useState('');

  useEffect(() => {
    if (!copiedMarkdown) return;
    const timer = setTimeout(() => setCopiedMarkdown(false), 3000);
    return () => clearTimeout(timer);
  }, [copiedMarkdown]);

  useEffect(() => {
    if (!downloadStatus) return;
    const timer = setTimeout(() => setDownloadStatus(''), 4000);
    return () => clearTimeout(timer);
  }, [downloadStatus]);

  const canExport =
    hasResults &&
    !isBusy &&
    (Boolean(originalRequest?.trim()) || Boolean(draftBriefText?.trim()));

  const getExportInput = () => ({
    draftBriefText,
    checklistItems,
    clientQuestions,
    originalRequest,
    clientReply,
    date: new Date(),
  });

  function handleDownloadTxt() {
    if (!canExport) return;
    const input = getExportInput();
    const dateStamp = formatExportDate(input.date);
    const filename = `briefready-brief-${dateStamp}.txt`;
    const content = buildExportPlainText(input);
    downloadTextFile(filename, content, 'text/plain;charset=utf-8');
    setExportError('');
    setDownloadStatus(`Downloaded ${filename}`);
    onExported?.();
  }

  function handleDownloadMd() {
    if (!canExport) return;
    const input = getExportInput();
    const dateStamp = formatExportDate(input.date);
    const filename = `briefready-brief-${dateStamp}.md`;
    const content = buildExportMarkdown(input);
    downloadTextFile(filename, content, 'text/markdown;charset=utf-8');
    setExportError('');
    setDownloadStatus(`Downloaded ${filename}`);
    onExported?.();
  }

  async function handleCopyMarkdown() {
    if (!canExport) return;
    const content = buildExportMarkdown(getExportInput());
    try {
      const ok = await copyTextToClipboard(content);
      if (ok) {
        setCopiedMarkdown(true);
        setDownloadStatus('');
        setExportError('');
        onExported?.();
      } else {
        setExportError('Could not copy Markdown automatically. Try downloading .md instead.');
      }
    } catch {
      setExportError('Clipboard access was blocked. Try downloading .md instead.');
    }
  }

  async function handleDownloadPdf() {
    if (!canExport || isExportingPdf) return;
    setIsExportingPdf(true);
    setExportError('');
    setDownloadStatus('');
    try {
      const input = getExportInput();
      const dateStamp = formatExportDate(input.date);
      await exportBriefAsPdf(input);
      setDownloadStatus(`Downloaded briefready-brief-${dateStamp}.pdf`);
      onExported?.();
    } catch (error) {
      setExportError(
        error?.message || 'Could not generate PDF file. Please try again.'
      );
    } finally {
      setIsExportingPdf(false);
    }
  }

  async function handleDownloadWord() {
    if (!canExport || isExportingDocx) return;
    setIsExportingDocx(true);
    setExportError('');
    setDownloadStatus('');
    try {
      const input = getExportInput();
      const dateStamp = formatExportDate(input.date);
      await exportBriefAsDocx(input);
      setDownloadStatus(`Downloaded briefready-brief-${dateStamp}.docx`);
      onExported?.();
    } catch (error) {
      setExportError(
        error?.message || 'Could not generate Word (.docx) file. Please try again.'
      );
    } finally {
      setIsExportingDocx(false);
    }
  }

  return (
    <section id="export-brief" className="card output-section" aria-labelledby="export-heading">
      <div className="section-header">
        <div className="section-title-group">
          <h2 id="export-heading" className="section-title">
            Export
          </h2>
          <span className="section-badge">
            {canExport ? 'PDF · Word · Text' : 'Empty'}
          </span>
        </div>
      </div>

      <p className="section-helper">
        Downloads your edited Draft brief, Deliverables checklist, Questions, date, and Original request together in your browser — nothing is uploaded or saved.
      </p>

      {!hasResults && !isBusy && (
        <div className="placeholder-box">
          <p className="placeholder-empty">
            Nothing to download yet. Analyse a client request above to enable PDF, Word (.docx), Markdown, and text exports.
          </p>
        </div>
      )}

      {isBusy && (
        <div className="placeholder-box" role="status" aria-live="polite">
          <p className="placeholder-empty">
            Export buttons will be ready once analysis completes…
          </p>
        </div>
      )}

      {canExport && (
        <>
          <div className="export-actions">
            <button
              type="button"
              className="primary-button button-with-spinner"
              onClick={handleDownloadPdf}
              disabled={isExportingPdf || isExportingDocx}
              aria-busy={isExportingPdf ? 'true' : 'false'}
            >
              {isExportingPdf ? (
                <>
                  <span className="spinner spinner--light" aria-hidden="true" />
                  <span>Generating PDF…</span>
                </>
              ) : (
                'Download PDF'
              )}
            </button>

            <button
              type="button"
              className="secondary-button button-with-spinner"
              onClick={handleDownloadWord}
              disabled={isExportingDocx || isExportingPdf}
              aria-busy={isExportingDocx ? 'true' : 'false'}
            >
              {isExportingDocx ? (
                <>
                  <span className="spinner" aria-hidden="true" />
                  <span>Generating Word…</span>
                </>
              ) : (
                'Download Word'
              )}
            </button>

            <button type="button" className="secondary-button" onClick={handleDownloadTxt}>
              Download as .txt
            </button>

            <button type="button" className="secondary-button" onClick={handleDownloadMd}>
              Download as .md
            </button>

            <button type="button" className="secondary-button" onClick={handleCopyMarkdown}>
              Copy as Markdown
            </button>

            {copiedMarkdown && (
              <span className="copy-confirmation" role="status" aria-live="polite">
                ✓ Copied
              </span>
            )}

            {downloadStatus && (
              <span className="copy-confirmation" role="status" aria-live="polite">
                ✓ {downloadStatus}
              </span>
            )}
          </div>
        </>
      )}

      {exportError && (
        <p className="feedback-message feedback-message--error" role="alert">
          <span aria-hidden="true">! </span>
          {exportError}
        </p>
      )}
    </section>
  );
}
