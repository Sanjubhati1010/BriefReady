/**
 * Pure export helpers for downloading or copying the combined BriefReady output
 * (Draft brief, Deliverables checklist, Questions for the client, date, and original request).
 */

export function formatExportDate(date = new Date()) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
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

export function downloadTextFile(filename, content, mimeType = 'text/plain;charset=utf-8') {
  if (typeof document === 'undefined' || typeof URL === 'undefined') {
    return;
  }

  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
