/**
 * Pure export helpers for building structured document data and formatting
 * Markdown / plain text exports from the user's edited brief, checklist, and questions.
 */

export function formatExportDate(date = new Date()) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

/**
 * Parses the user's edited Draft brief text into `{ heading, lines }` blocks
 * without discarding custom headings or edits.
 */
export function parseDraftBriefSections(draftBriefText = '') {
  const normalized = String(draftBriefText || '').replace(/\r\n/g, '\n').trim();
  if (!normalized) {
    return [{ heading: 'Project brief', lines: ['To be confirmed'] }];
  }

  const rawBlocks = normalized
    .split(/\n{2,}/)
    .map((block) => block.trim())
    .filter(Boolean);

  return rawBlocks.map((block) => {
    const lines = block
      .split('\n')
      .map((line) => line.trim())
      .filter(Boolean);

    if (lines.length === 1) {
      return { heading: '', lines };
    }

    const [firstLine, ...rest] = lines;
    // If the first line does not start like a bullet, treat it as the section heading.
    if (!firstLine.startsWith('-') && !firstLine.startsWith('*')) {
      return { heading: firstLine, lines: rest };
    }

    return { heading: '', lines };
  });
}

/**
 * Builds the canonical document data model from the user's current edited text
 * (used by PDF, Word, Markdown, and plain-text exporters).
 */
export function buildExportDocumentData({
  draftBriefText = '',
  checklistItems = [],
  clientQuestions = [],
  originalRequest = '',
  clientReply = '',
  date = new Date(),
} = {}) {
  const safeOriginal = String(originalRequest || '').trim();
  const safeReply = String(clientReply || '').trim();
  const safeBrief = String(draftBriefText || '').trim();
  const dateString = formatExportDate(date);

  const isEmpty = !safeOriginal && !safeBrief;

  const briefSections = parseDraftBriefSections(safeBrief);

  const checklist =
    Array.isArray(checklistItems) && checklistItems.length > 0
      ? checklistItems
          .filter((item) => item && typeof item.text === 'string' && item.text.trim())
          .map((item) => ({
            text: item.text.trim(),
          }))
      : [{ text: 'Deliverables: To be confirmed' }];

  const sortedQuestions = Array.isArray(clientQuestions)
    ? [...clientQuestions]
        .map((q, index) => ({
          priority: typeof q?.priority === 'number' ? q.priority : 1,
          priorityLabel: q?.priorityLabel || 'Scope and deliverables',
          text: typeof q?.text === 'string' ? q.text.trim() : '',
          order: index,
        }))
        .filter((q) => q.text.length > 0)
        .sort((a, b) => a.priority - b.priority || a.order - b.order)
        .map(({ order: _order, ...q }, index) => ({
          number: index + 1,
          ...q,
        }))
    : [];

  return {
    title: 'BriefReady Project Brief',
    date: dateString,
    fileBaseName: `briefready-brief-${dateString}`,
    isEmpty,
    briefSections,
    checklist,
    questions: sortedQuestions,
    originalRequest: safeOriginal,
    clientReply: safeReply,
  };
}

export function buildExportMarkdown({
  draftBriefText = '',
  checklistItems = [],
  clientQuestions = [],
  originalRequest = '',
  clientReply = '',
  date = new Date(),
}) {
  const dateString = formatExportDate(date);

  const checklistLines =
    Array.isArray(checklistItems) && checklistItems.length > 0
      ? checklistItems
          .map((item) => `- [${item.checked ? 'x' : ' '}] ${item.text}`)
          .join('\n')
      : '- [ ] Deliverables: To be confirmed';

  const questionLines =
    Array.isArray(clientQuestions) && clientQuestions.length > 0
      ? clientQuestions
          .map(
            (q, index) =>
              `${index + 1}. **Priority ${q.priority} (${q.priorityLabel}):** ${q.text}`
          )
          .join('\n')
      : 'No open questions.';

  const parts = [
    '# BriefReady Project Brief',
    '',
    `Date: ${dateString}`,
    '',
    '## Draft brief',
    '',
    draftBriefText.trim() || 'To be confirmed',
    '',
    '## Deliverables checklist',
    '',
    checklistLines,
    '',
    '## Questions for the client',
    '',
    questionLines,
    '',
    '## Original request',
    '',
    originalRequest.trim(),
  ];

  if (clientReply && clientReply.trim()) {
    parts.push('', '## Merged client reply', '', clientReply.trim());
  }

  return parts.join('\n');
}

export function buildExportPlainText({
  draftBriefText = '',
  checklistItems = [],
  clientQuestions = [],
  originalRequest = '',
  clientReply = '',
  date = new Date(),
}) {
  const dateString = formatExportDate(date);

  const checklistLines =
    Array.isArray(checklistItems) && checklistItems.length > 0
      ? checklistItems
          .map((item) => `[${item.checked ? 'x' : ' '}] ${item.text}`)
          .join('\n')
      : '[ ] Deliverables: To be confirmed';

  const questionLines =
    Array.isArray(clientQuestions) && clientQuestions.length > 0
      ? clientQuestions
          .map(
            (q, index) =>
              `${index + 1}. [Priority ${q.priority} - ${q.priorityLabel}] ${q.text}`
          )
          .join('\n')
      : 'No open questions.';

  const parts = [
    'BRIEFREADY PROJECT BRIEF',
    `Date: ${dateString}`,
    '',
    '--- DRAFT BRIEF ---',
    draftBriefText.trim() || 'To be confirmed',
    '',
    '--- DELIVERABLES CHECKLIST ---',
    checklistLines,
    '',
    '--- QUESTIONS FOR THE CLIENT ---',
    questionLines,
    '',
    '--- ORIGINAL REQUEST ---',
    originalRequest.trim(),
  ];

  if (clientReply && clientReply.trim()) {
    parts.push('', '--- MERGED CLIENT REPLY ---', clientReply.trim());
  }

  return parts.join('\n');
}

export function downloadBlobFile(filename, blob) {
  if (typeof document === 'undefined' || typeof URL === 'undefined') {
    return;
  }

  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

export function downloadTextFile(filename, content, mimeType = 'text/plain;charset=utf-8') {
  if (typeof Blob === 'undefined') {
    return;
  }
  const blob = new Blob([content], { type: mimeType });
  downloadBlobFile(filename, blob);
}
