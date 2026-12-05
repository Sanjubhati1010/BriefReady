import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildExportMarkdown,
  buildExportPlainText,
  formatExportDate,
} from './exportUtils.js';

test('formatExportDate formats YYYY-MM-DD cleanly', () => {
  const fixed = new Date(2026, 11, 5); // 2026-12-05 local
  assert.equal(formatExportDate(fixed), '2026-12-05');
});

test('buildExportMarkdown includes brief, checklist, questions, date, and original request at the end', () => {
  const md = buildExportMarkdown({
    draftBriefText: 'Deliverables\n- Build a website.',
    checklistItems: [
      { id: '1', text: 'Build a website.', checked: true },
      { id: '2', text: 'Features: To be confirmed', checked: false },
    ],
    clientQuestions: [
      {
        id: 'q1',
        priority: 4,
        priorityLabel: 'Budget',
        text: 'Could you please share your budget range?',
      },
    ],
    originalRequest: 'Build a modern website quickly.',
    date: new Date(2026, 11, 5),
  });

  assert.match(md, /Date: 2026-12-05/);
  assert.match(md, /## Draft brief/);
  assert.match(md, /- \[x\] Build a website\./);
  assert.match(md, /- \[ \] Features: To be confirmed/);
  assert.match(md, /1\. \*\*Priority 4 \(Budget\):\*\* Could you please share your budget range\?/);
  assert.ok(md.endsWith('## Original request\n\nBuild a modern website quickly.'));
});

test('buildExportPlainText includes brief, checklist, questions, date, and original request', () => {
  const txt = buildExportPlainText({
    draftBriefText: 'Deliverables\n- Gym poster.',
    checklistItems: [{ id: '1', text: 'Gym poster.', checked: false }],
    clientQuestions: [],
    originalRequest: 'Ek mast sa gym ka poster bana do.',
    clientReply: 'A4 size, red and black.',
    date: new Date(2026, 11, 5),
  });

  assert.match(txt, /Date: 2026-12-05/);
  assert.match(txt, /\[ \] Gym poster\./);
  assert.match(txt, /No open questions\./);
  assert.match(txt, /--- ORIGINAL REQUEST ---\nEk mast sa gym ka poster bana do\./);
  assert.match(txt, /--- MERGED CLIENT REPLY ---\nA4 size, red and black\./);
});
