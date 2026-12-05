/**
 * Pure, deterministic generators that turn validated Review items into:
 * 1) an editable Draft brief (strictly from "confirmed" items),
 * 2) an editable Deliverables checklist, and
 * 3) prioritised, polite Questions for the client.
 *
 * These functions never call an AI model and never invent requirements.
 */

export const BRIEF_SECTIONS = [
  'Project overview',
  'Deliverables',
  'Features',
  'Style',
  'Timeline',
  'Content provided by',
  'Budget',
  'Definition of done',
];

export const QUESTION_PRIORITIES = {
  1: 'Scope and deliverables',
  2: 'Timeline',
  3: 'Content and who provides it',
  4: 'Budget',
  5: 'Style and references',
  6: 'Definition of done',
};

const SECTION_DEFAULT_QUESTIONS = {
  'Project overview': {
    priority: 1,
    topic: 'Project overview',
    text: 'Could you please share a brief overview of what you want built and its main goal?',
  },
  Deliverables: {
    priority: 1,
    topic: 'Deliverables',
    text: 'What exact deliverables or pages should be included in the project?',
  },
  Features: {
    priority: 1,
    topic: 'Features',
    text: 'Which features or functionality should be included?',
  },
  Timeline: {
    priority: 2,
    topic: 'Timeline',
    text: 'Could you please share your preferred timeline or target launch date?',
  },
  'Content provided by': {
    priority: 3,
    topic: 'Content provided by',
    text: 'Could you please let me know who will provide the text, images, or other project content?',
  },
  Budget: {
    priority: 4,
    topic: 'Budget',
    text: 'Could you please share your budget range for this project?',
  },
  Style: {
    priority: 5,
    topic: 'Style',
    text: 'Could you please share any style preferences, brand guidelines, or reference examples?',
  },
  'Definition of done': {
    priority: 6,
    topic: 'Definition of done',
    text: 'How will we both agree that the project is finished and ready for handover?',
  },
};

// Maps an item's topic string to one of the 8 Draft brief sections.
function mapTopicToBriefSection(topic = '') {
  const lower = topic.toLowerCase();

  if (/(timeline|deadline|schedule|launch|turnaround|speed)/.test(lower)) {
    return 'Timeline';
  }
  if (/(budget|price|pricing|cost|rate|payment)/.test(lower)) {
    return 'Budget';
  }
  if (/(content|copy|supplier|footage|asset|material|text|photo|image)/.test(lower)) {
    return 'Content provided by';
  }
  if (/(style|design|tone|look|brand|visual|reference|aesthetic)/.test(lower)) {
    return 'Style';
  }
  if (/(definition of done|handover|acceptance|hosting|deploy|revision|done)/.test(lower)) {
    return 'Definition of done';
  }
  if (/(feature|function|integration|login|form|payment gateway|usability)/.test(lower)) {
    return 'Features';
  }
  if (/(deliverable|page|sitemap|output|format|screen|video|logo|article)/.test(lower)) {
    return 'Deliverables';
  }
  return 'Project overview';
}

// Groups confirmed item summaries into the 8 Draft brief sections.
// "Project overview" is filled from confirmed Deliverable items when no separate overview item exists.
function groupConfirmedBySection(items) {
  const safeItems = Array.isArray(items) ? items : [];
  const grouped = Object.fromEntries(BRIEF_SECTIONS.map((name) => [name, []]));
  const confirmedDeliverables = [];

  for (const item of safeItems) {
    if (item?.category !== 'confirmed') {
      continue;
    }
    const sectionName = mapTopicToBriefSection(item.topic);
    grouped[sectionName].push(`- ${item.summary}`);

    if ((item.topic || '').toLowerCase().includes('deliverable')) {
      confirmedDeliverables.push(`- ${item.summary}`);
    }
  }

  if (grouped['Project overview'].length === 0 && confirmedDeliverables.length > 0) {
    grouped['Project overview'].push(...confirmedDeliverables);
  }

  return grouped;
}

// Checks whether a topic belongs in the Deliverables checklist.
function isDeliverableOrFeatureTopic(topic = '') {
  const lower = topic.toLowerCase();
  return /(deliverable|page|sitemap|feature|function|output|format|screen|scope|definition of done|done|handover|usability)/.test(
    lower
  );
}

// Maps an unclear or missing item's topic to priority 1..6.
function getQuestionPriority(topic = '') {
  const lower = topic.toLowerCase();

  // (2) Timeline
  if (/(timeline|deadline|schedule|launch|turnaround|speed)/.test(lower)) {
    return 2;
  }
  // (3) Content and who provides it
  if (/(content|copy|supplier|footage|asset|material|text|photo|image)/.test(lower)) {
    return 3;
  }
  // (4) Budget
  if (/(budget|price|pricing|cost|rate|payment)/.test(lower)) {
    return 4;
  }
  // (5) Style and references
  if (/(style|design|tone|look|brand|visual|reference|aesthetic)/.test(lower)) {
    return 5;
  }
  // (6) Definition of done (after style)
  if (/(definition of done|handover|acceptance|hosting|deploy|revision|done)/.test(lower)) {
    return 6;
  }
  // (1) Scope, deliverables, pages, and features first
  return 1;
}

// Formats a single polite, simple-English question without inventing details.
function formatQuestionText(item, priority) {
  const topicLower = (item.topic || 'this detail').toLowerCase();

  // If the client used a specific vague phrase, ask about that exact phrase.
  if (item.quote) {
    if (priority === 2) {
      return `You mentioned "${item.quote}" — could you please share the exact deadline or target date you have in mind?`;
    }
    if (priority === 3) {
      return `You mentioned "${item.quote}" — could you please clarify what content or materials you will provide?`;
    }
    if (priority === 4) {
      return `You mentioned "${item.quote}" — could you please share the budget range you have in mind?`;
    }
    if (priority === 5) {
      return `You mentioned "${item.quote}" — could you please share 2 or 3 style examples or references you like?`;
    }
    if (priority === 6) {
      return `You mentioned "${item.quote}" — how will we both agree that the project is finished and ready for handover?`;
    }
    return `You mentioned "${item.quote}" for ${topicLower} — could you please clarify what specific deliverables or features you expect?`;
  }

  // Otherwise, ask directly about the missing detail in simple English.
  if (priority === 2) {
    return SECTION_DEFAULT_QUESTIONS.Timeline.text;
  }
  if (priority === 3) {
    return SECTION_DEFAULT_QUESTIONS['Content provided by'].text;
  }
  if (priority === 4) {
    return SECTION_DEFAULT_QUESTIONS.Budget.text;
  }
  if (priority === 5) {
    return SECTION_DEFAULT_QUESTIONS.Style.text;
  }
  if (priority === 6) {
    return SECTION_DEFAULT_QUESTIONS['Definition of done'].text;
  }
  if (/(page|sitemap)/.test(topicLower)) {
    return 'Could you please let me know which pages or sections need to be included?';
  }
  if (/(feature|function)/.test(topicLower)) {
    return SECTION_DEFAULT_QUESTIONS.Features.text;
  }
  return `Could you please clarify the requirements for ${topicLower}?`;
}

/**
 * 1) Builds the editable Draft brief text strictly from "confirmed" items.
 *    "Project overview" is filled from confirmed Deliverable items when present.
 *    Every section without confirmed items is set to "To be confirmed".
 */
export function buildDraftBrief(items) {
  const grouped = groupConfirmedBySection(items);

  return BRIEF_SECTIONS.map((sectionName) => {
    const lines = grouped[sectionName];
    const body = lines.length > 0 ? lines.join('\n') : 'To be confirmed';
    return `${sectionName}\n${body}`;
  }).join('\n\n');
}

/**
 * 2) Builds editable Deliverables checklist items from validated review points.
 *    Confirmed deliverables/features become normal lines; unresolved ones are
 *    explicitly marked "To be confirmed".
 */
export function buildDeliverablesChecklist(items) {
  const safeItems = Array.isArray(items) ? items : [];
  const checklist = [];

  safeItems.forEach((item, index) => {
    if (!item || !isDeliverableOrFeatureTopic(item.topic)) {
      return;
    }

    if (item.category === 'confirmed') {
      checklist.push({
        id: `chk-${item.id || index + 1}`,
        text: item.summary,
        checked: false,
        status: 'confirmed',
      });
    } else {
      checklist.push({
        id: `chk-${item.id || index + 1}`,
        text: `${item.topic}: To be confirmed`,
        checked: false,
        status: 'tbc',
      });
    }
  });

  if (checklist.length === 0) {
    checklist.push({
      id: 'chk-default',
      text: 'Deliverables: To be confirmed',
      checked: false,
      status: 'tbc',
    });
  }

  return checklist;
}

/**
 * 3) Builds prioritised, simple-English questions for each "unclear" or
 *    "missing" item AND ensures every Draft brief section that still says
 *    "To be confirmed" has a matching question in priority order 1..6.
 */
export function buildClientQuestions(items) {
  const safeItems = Array.isArray(items) ? items : [];
  const questions = [];
  const coveredSections = new Set();

  safeItems.forEach((item, index) => {
    if (!item || (item.category !== 'unclear' && item.category !== 'missing')) {
      return;
    }

    const priority = getQuestionPriority(item.topic);
    const briefSection = mapTopicToBriefSection(item.topic);
    coveredSections.add(briefSection);

    questions.push({
      id: `q-${item.id || index + 1}`,
      priority,
      priorityLabel: QUESTION_PRIORITIES[priority],
      topic: item.topic,
      text: formatQuestionText(item, priority),
      order: index,
    });
  });

  // Ensure every "To be confirmed" draft brief section has at least one question.
  const groupedConfirmed = groupConfirmedBySection(safeItems);
  let extraOrder = safeItems.length;

  for (const sectionName of BRIEF_SECTIONS) {
    const isTbc = groupedConfirmed[sectionName].length === 0;
    if (!isTbc || coveredSections.has(sectionName)) {
      continue;
    }

    const template = SECTION_DEFAULT_QUESTIONS[sectionName];
    questions.push({
      id: `q-section-${sectionName.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`,
      priority: template.priority,
      priorityLabel: QUESTION_PRIORITIES[template.priority],
      topic: template.topic,
      text: template.text,
      order: extraOrder,
    });
    extraOrder += 1;
  }

  // Sort by priority 1 -> 6 while preserving original order within the same priority.
  questions.sort((a, b) => a.priority - b.priority || a.order - b.order);

  return questions.map(({ order: _order, ...question }) => question);
}

/**
 * Formats the editable question list into clean plain text for clipboard copying.
 */
export function formatQuestionsForCopy(questions) {
  if (!Array.isArray(questions) || questions.length === 0) {
    return '';
  }

  return questions
    .map(
      (q, index) =>
        `${index + 1}. [Priority ${q.priority} - ${q.priorityLabel}] ${q.text}`
    )
    .join('\n');
}
