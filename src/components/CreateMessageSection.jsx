import { useEffect, useMemo, useState } from 'react';
import {
  buildClientMessage,
  buildMailtoLink,
  buildScopeConfirmationMessage,
  buildWhatsAppLink,
  detectRequestLanguage,
  splitEmailSubjectAndBody,
} from '../lib/messageUtils.js';
import { copyTextToClipboard } from '../lib/requestUtils.js';

export function CreateMessageSection({
  items,
  questions,
  originalText,
  clientReply,
  onAction,
}) {
  const detectedLanguage = useMemo(
    () => detectRequestLanguage(originalText),
    [originalText]
  );

  const [channel, setChannel] = useState('whatsapp');
  const [tone, setTone] = useState('friendly');
  const [language, setLanguage] = useState(detectedLanguage);

  const [messageText, setMessageText] = useState('');
  const [defaultSubject, setDefaultSubject] = useState('');
  const [copiedMessage, setCopiedMessage] = useState(false);
  const [copyError, setCopyError] = useState('');

  const [confirmationText, setConfirmationText] = useState('');
  const [copiedConfirmation, setCopiedConfirmation] = useState(false);
  const [confirmationCopyError, setConfirmationCopyError] = useState('');

  // Reset default language when a new original request is analysed.
  useEffect(() => {
    setLanguage(detectedLanguage);
  }, [detectedLanguage, originalText]);

  // Rebuild the editable message when source data or options change.
  useEffect(() => {
    const built = buildClientMessage({
      items,
      questions,
      channel,
      tone,
      language,
    });
    setMessageText(built.fullText);
    setDefaultSubject(built.subject);
  }, [items, questions, channel, tone, language]);

  // Rebuild the Scope confirmation message whenever a client reply is merged.
  const hasMergedReply = Boolean(clientReply && clientReply.trim());
  useEffect(() => {
    if (!hasMergedReply) {
      setConfirmationText('');
      return;
    }
    setConfirmationText(
      buildScopeConfirmationMessage({
        items,
        questions,
        language,
        tone,
      })
    );
  }, [hasMergedReply, items, questions, language, tone]);

  useEffect(() => {
    if (!copiedMessage) return;
    const timer = setTimeout(() => setCopiedMessage(false), 2500);
    return () => clearTimeout(timer);
  }, [copiedMessage]);

  useEffect(() => {
    if (!copiedConfirmation) return;
    const timer = setTimeout(() => setCopiedConfirmation(false), 2500);
    return () => clearTimeout(timer);
  }, [copiedConfirmation]);

  const whatsAppLink = useMemo(
    () => buildWhatsAppLink(messageText),
    [messageText]
  );

  const emailParts = useMemo(
    () => splitEmailSubjectAndBody(messageText, defaultSubject),
    [messageText, defaultSubject]
  );

  const mailtoLink = useMemo(
    () => buildMailtoLink(emailParts.subject, emailParts.body),
    [emailParts.subject, emailParts.body]
  );

  const confirmationWhatsApp = useMemo(
    () => buildWhatsAppLink(confirmationText),
    [confirmationText]
  );

  const confirmationMailto = useMemo(
    () =>
      buildMailtoLink(
        language === 'hindi'
          ? 'स्कोप कन्फर्मेशन — कृपया OK लिखकर जवाब दें'
          : language === 'hinglish'
            ? 'Scope confirmation — confirm karne ke liye OK reply karein'
            : 'Scope confirmation — please reply OK to confirm',
        confirmationText
      ),
    [confirmationText, language]
  );

  async function handleCopyMessage() {
    if (!messageText.trim()) return;
    try {
      const ok = await copyTextToClipboard(messageText);
      if (ok) {
        setCopiedMessage(true);
        setCopyError('');
        onAction?.();
      } else {
        setCopyError('Could not copy automatically. Please copy manually.');
      }
    } catch {
      setCopyError('Clipboard access was blocked. Please copy manually.');
    }
  }

  async function handleCopyConfirmation() {
    if (!confirmationText.trim()) return;
    try {
      const ok = await copyTextToClipboard(confirmationText);
      if (ok) {
        setCopiedConfirmation(true);
        setConfirmationCopyError('');
        onAction?.();
      } else {
        setConfirmationCopyError('Could not copy automatically. Please copy manually.');
      }
    } catch {
      setConfirmationCopyError('Clipboard access was blocked. Please copy manually.');
    }
  }

  const questionCount = Array.isArray(questions) ? questions.length : 0;

  return (
    <section
      id="create-message"
      className="card output-section section-reveal"
      aria-labelledby="create-message-heading"
    >
      <div className="section-header">
        <div className="section-title-group">
          <h2 id="create-message-heading" className="section-title">
            Create message
          </h2>
          <span className="section-badge">
            {questionCount === 0 ? 'All confirmed' : 'Client-ready'}
          </span>
        </div>
      </div>

      <p className="section-helper">
        Builds a ready-to-send WhatsApp or Email message from your Confirmed points and Questions. Pick your options, edit if needed, then copy or open it directly.
      </p>

      <div className="message-controls">
        <fieldset className="toggle-group">
          <legend className="toggle-legend">Channel</legend>
          <div className="toggle-buttons">
            <button
              type="button"
              className={`toggle-button${channel === 'whatsapp' ? ' toggle-button--active' : ''}`}
              aria-pressed={channel === 'whatsapp'}
              onClick={() => setChannel('whatsapp')}
            >
              WhatsApp
            </button>
            <button
              type="button"
              className={`toggle-button${channel === 'email' ? ' toggle-button--active' : ''}`}
              aria-pressed={channel === 'email'}
              onClick={() => setChannel('email')}
            >
              Email
            </button>
          </div>
        </fieldset>

        <fieldset className="toggle-group">
          <legend className="toggle-legend">Tone</legend>
          <div className="toggle-buttons">
            <button
              type="button"
              className={`toggle-button${tone === 'friendly' ? ' toggle-button--active' : ''}`}
              aria-pressed={tone === 'friendly'}
              onClick={() => setTone('friendly')}
            >
              Friendly
            </button>
            <button
              type="button"
              className={`toggle-button${tone === 'professional' ? ' toggle-button--active' : ''}`}
              aria-pressed={tone === 'professional'}
              onClick={() => setTone('professional')}
            >
              Professional
            </button>
          </div>
        </fieldset>

        <fieldset className="toggle-group">
          <legend className="toggle-legend">
            Language
            {detectedLanguage === 'hindi'
              ? ' (Hindi detected)'
              : detectedLanguage === 'hinglish'
                ? ' (Hinglish detected)'
                : ''}
          </legend>
          <div className="toggle-buttons">
            <button
              type="button"
              className={`toggle-button${language === 'hindi' ? ' toggle-button--active' : ''}`}
              aria-pressed={language === 'hindi'}
              onClick={() => setLanguage('hindi')}
            >
              Hindi
            </button>
            <button
              type="button"
              className={`toggle-button${language === 'hinglish' ? ' toggle-button--active' : ''}`}
              aria-pressed={language === 'hinglish'}
              onClick={() => setLanguage('hinglish')}
            >
              Hinglish
            </button>
            <button
              type="button"
              className={`toggle-button${language === 'english' ? ' toggle-button--active' : ''}`}
              aria-pressed={language === 'english'}
              onClick={() => setLanguage('english')}
            >
              {detectedLanguage === 'english' ? 'English' : 'Switch to English'}
            </button>
          </div>
        </fieldset>
      </div>

      <div className="editable-section-body">
        <label htmlFor="create-message-editor" className="helper-label">
          {questionCount === 0
            ? 'All key details are confirmed — edit this confirmation note before sending:'
            : 'Edit the message before copying or opening it in WhatsApp or email:'}
        </label>
        <textarea
          id="create-message-editor"
          className="message-textarea"
          rows={10}
          value={messageText}
          onChange={(event) => setMessageText(event.target.value)}
        />

        {(whatsAppLink.isTruncated || mailtoLink.isTruncated) && (
          <p className="helper-label">
            Note: This message is long for a URL link — use <strong>Copy message</strong> to paste the full text.
          </p>
        )}

        <div className="message-actions">
          <button
            type="button"
            className="primary-button"
            onClick={handleCopyMessage}
            disabled={!messageText.trim()}
          >
            Copy message
          </button>

          <a
            href={whatsAppLink.url}
            target="_blank"
            rel="noopener noreferrer"
            className="secondary-button link-button"
            onClick={() => onAction?.()}
          >
            Open in WhatsApp
          </a>

          <a
            href={mailtoLink.url}
            className="secondary-button link-button"
            onClick={() => onAction?.()}
          >
            Open in email
          </a>

          {copiedMessage && (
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
      </div>

      {hasMergedReply && (
        <div className="scope-confirmation-block section-reveal" aria-labelledby="scope-confirmation-heading">
          <div className="section-header">
            <div className="section-title-group">
              <h3 id="scope-confirmation-heading" className="scope-confirmation-title">
                Scope confirmation message
              </h3>
              <span className="section-badge">After reply merge</span>
            </div>
          </div>

          <div className="editable-section-body">
            <label htmlFor="scope-confirmation-editor" className="helper-label">
              Lists only confirmed items and what is still open. Edit before sending:
            </label>
            <textarea
              id="scope-confirmation-editor"
              className="message-textarea"
              rows={9}
              value={confirmationText}
              onChange={(event) => setConfirmationText(event.target.value)}
            />

            {(confirmationWhatsApp.isTruncated || confirmationMailto.isTruncated) && (
              <p className="helper-label">
                Note: This confirmation is long for a URL link — use <strong>Copy message</strong> to paste the full text.
              </p>
            )}

            <div className="message-actions">
              <button
                type="button"
                className="primary-button"
                onClick={handleCopyConfirmation}
                disabled={!confirmationText.trim()}
              >
                Copy message
              </button>

              <a
                href={confirmationWhatsApp.url}
                target="_blank"
                rel="noopener noreferrer"
                className="secondary-button link-button"
                onClick={() => onAction?.()}
              >
                Open in WhatsApp
              </a>

              <a
                href={confirmationMailto.url}
                className="secondary-button link-button"
                onClick={() => onAction?.()}
              >
                Open in email
              </a>

              {copiedConfirmation && (
                <span className="copy-confirmation" role="status" aria-live="polite">
                  ✓ Copied
                </span>
              )}
            </div>

            {confirmationCopyError && (
              <p className="feedback-message feedback-message--error" role="alert">
                {confirmationCopyError}
              </p>
            )}
          </div>
        </div>
      )}
    </section>
  );
}
