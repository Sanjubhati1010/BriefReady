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

const PERFORMANCE_TOPIC_PATTERN =
  /(performance|speed|loading|latency|load\s*time|page\s*speed|turnaround)/i;
const STYLE_TOPIC_PATTERN =
  /(style|design|tone|look|brand|visual|aesthetic|appearance|reference|theme|color|colour|vibe|\bui\b)/i;
const GOALS_TOPIC_PATTERN = /(goal|goals|outcome|growth|kpi|metric|marketing\s*goal)/i;
const USABILITY_TOPIC_PATTERN = /(usability|ease\s*of\s*use|\bux\b|user\s*experience)/i;
const DECISION_TOPIC_PATTERN = /(decision\s*criteria|decision)/i;

const PERFORMANCE_QUOTE_TERMS = [
  'fast',
  'faster',
  'quick',
  'quickly',
  'tez',
  'tezi',
  'jaldi',
  'jaldi se',
  'jitna jaldi ho sake',
  'fatafat',
  'turant',
  'speedy',
  'rapid',
  'high speed',
  'तेज़',
  'तेज',
  'जल्दी',
  'जल्दी से',
  'जितना जल्दी हो सके',
  'फटाफट',
  'तुरंत',
];

const STYLE_QUOTE_TERMS = [
  'modern',
  'mast',
  'achha',
  'achhi',
  'acchi',
  'accha',
  'acha',
  'badhiya',
  'badiya',
  'clean',
  'professional',
  'attractive',
  'nice',
  'good',
  'great',
  'best',
  'beautiful',
  'pretty',
  'cool',
  'awesome',
  'amazing',
  'creative',
  'unique',
  'premium',
  'sleek',
  'minimal',
  'minimalist',
  'aesthetic',
  'trendy',
  'catchy',
  'engaging',
  'polished',
  'stunning',
  'elegant',
  'classy',
  'fancy',
  'zabardast',
  'shaandaar',
  'shandaar',
  'sundar',
  'pyara',
  'pyari',
  'simple sa',
  'simple si',
  'high quality',
  'high-quality',
  'eye-catching',
  'eye catching',
  'top notch',
  'top-notch',
  'मॉडर्न',
  'मस्त',
  'अच्छा',
  'अच्छी',
  'अच्छे',
  'बढ़िया',
  'सुंदर',
  'शानदार',
  'ज़बरदस्त',
  'जबरदस्त',
  'प्रोफेशनल',
  'आकर्षक',
  'क्रिएटिव',
  'यूनिक',
  'प्रीमियम',
  'सिंपल सा',
  'सिंपल सी',
];

const GOALS_QUOTE_TERMS = [
  'viral',
  'trending',
  'followers aur sales badha',
  'sales badha do',
  'followers badha do',
  'badha do',
  'वायरल',
  'ट्रेंडिंग',
  'फॉलोअर्स और सेल्स बढ़ा दो',
  'सेल्स बढ़ा दो',
  'फॉलोअर्स बढ़ा दो',
  'बढ़ा दो',
];

const USABILITY_QUOTE_TERMS = ['user-friendly', 'user friendly'];

const DECISION_QUOTE_TERMS = [
  'tum dekh lo',
  'aap dekh lo',
  'khud dekh lo',
  'apne hisab se',
  'apne hisaab se',
  'तुम देख लो',
  'आप देख लो',
  'खुद देख लो',
  'अपने हिसाब से',
];

function escapeRegex(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function buildQuoteTermMatcher(terms) {
  const alternatives = terms
    .map((term) => term.normalize('NFC').trim().split(/\s+/).map(escapeRegex).join('\\s+'))
    .join('|');
  return new RegExp(`(?<![\\p{L}\\p{M}\\p{N}_])(?:${alternatives})(?![\\p{L}\\p{M}\\p{N}_])`, 'iu');
}

const PERFORMANCE_QUOTE_PATTERN = buildQuoteTermMatcher(PERFORMANCE_QUOTE_TERMS);
const STYLE_QUOTE_PATTERN = buildQuoteTermMatcher(STYLE_QUOTE_TERMS);
const GOALS_QUOTE_PATTERN = buildQuoteTermMatcher(GOALS_QUOTE_TERMS);
const USABILITY_QUOTE_PATTERN = buildQuoteTermMatcher(USABILITY_QUOTE_TERMS);
const DECISION_QUOTE_PATTERN = buildQuoteTermMatcher(DECISION_QUOTE_TERMS);

function normalizeQuoteText(quote) {
  return typeof quote === 'string' ? quote.normalize('NFC').trim() : '';
}

function isPerformanceItem(item) {
  const topic = item?.topic || '';
  const quote = normalizeQuoteText(item?.quote);
  if (PERFORMANCE_TOPIC_PATTERN.test(topic)) {
    return true;
  }
  return Boolean(quote && PERFORMANCE_QUOTE_PATTERN.test(quote));
}

function isStyleItem(item) {
  const topic = item?.topic || '';
  const quote = normalizeQuoteText(item?.quote);
  if (quote && STYLE_QUOTE_PATTERN.test(quote)) {
    return true;
  }
  if (/deliverable/i.test(topic)) {
    return false;
  }
  return STYLE_TOPIC_PATTERN.test(topic);
}

// Maps an item's topic string to one of the 8 Draft brief sections.
function mapTopicToBriefSection(topic = '') {
  const lower = topic.toLowerCase();

  if (/(timeline|deadline|schedule|launch|turnaround)/.test(lower)) {
    return 'Timeline';
  }
  if (/(budget|price|pricing|cost|rate|payment)/.test(lower)) {
    return 'Budget';
  }
  if (/(content|copy|supplier|footage|asset|material|text|photo|image)/.test(lower)) {
    return 'Content provided by';
  }
  if (STYLE_TOPIC_PATTERN.test(lower) && !lower.includes('deliverable')) {
    return 'Style';
  }
  if (/(definition of done|handover|acceptance|hosting|deploy|revision|done)/.test(lower)) {
    return 'Definition of done';
  }
  if (/(feature|function|integration|login|form|payment gateway|usability)/.test(lower)) {
    return 'Features';
  }
  if (/(performance|speed|loading|latency)/.test(lower)) {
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

// Maps an unclear or missing item (or topic string) to priority 1..6.
function getQuestionPriority(itemOrTopic = '') {
  const item =
    typeof itemOrTopic === 'string' ? { topic: itemOrTopic, quote: null } : itemOrTopic || {};
  const lower = (item.topic || '').toLowerCase();

  // (2) Timeline, delivery speed, and performance targets
  if (/(timeline|deadline|schedule|launch|turnaround|speed|performance|loading)/.test(lower) || isPerformanceItem(item)) {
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
  if (isStyleItem(item)) {
    return 5;
  }
  // (6) Definition of done (after style)
  if (/(definition of done|handover|acceptance|hosting|deploy|revision|done)/.test(lower)) {
    return 6;
  }
  // (1) Scope, deliverables, pages, and features first
  return 1;
}

/**
 * Classifies an item + priority into a topic-matched question kind so
 * performance, style, timeline, budget, and scope questions never use the wrong template.
 */
export function getQuestionKind(item, priority = getQuestionPriority(item)) {
  const topicLower = (item?.topic || '').toLowerCase();
  const quote = normalizeQuoteText(item?.quote);

  if (isPerformanceItem(item)) {
    return 'performance';
  }
  if (isStyleItem(item) || priority === 5) {
    return 'style';
  }
  if (priority === 2) {
    return 'timeline';
  }
  if (priority === 3) {
    return 'content';
  }
  if (priority === 4) {
    return 'budget';
  }
  if (priority === 6) {
    return 'definition_of_done';
  }
  if (GOALS_TOPIC_PATTERN.test(topicLower) || (quote && GOALS_QUOTE_PATTERN.test(quote))) {
    return 'goals';
  }
  if (USABILITY_TOPIC_PATTERN.test(topicLower) || (quote && USABILITY_QUOTE_PATTERN.test(quote))) {
    return 'usability';
  }
  if (DECISION_TOPIC_PATTERN.test(topicLower) || (quote && DECISION_QUOTE_PATTERN.test(quote))) {
    return 'decision_criteria';
  }
  if (/(page|sitemap)/.test(topicLower)) {
    return 'pages';
  }
  if (/(feature|function)/.test(topicLower)) {
    return 'features';
  }
  if (/deliverable/.test(topicLower)) {
    return 'deliverables';
  }
  if (/project overview/.test(topicLower)) {
    return 'project_overview';
  }
  return 'scope';
}

// Formats a single polite, simple-English question matching the item's topic.
function formatQuestionText(item, priority) {
  const topicLower = (item.topic || 'this detail').toLowerCase();
  const kind = getQuestionKind(item, priority);

  if (item.quote) {
    switch (kind) {
      case 'performance':
        return `You mentioned "${item.quote}" — what does "${item.quote}" mean for you (for example, how fast should pages load or by what date should it be ready)?`;
      case 'style':
        return `You mentioned "${item.quote}" — could you please share 2 or 3 examples or references of the style you like?`;
      case 'timeline':
        return `You mentioned "${item.quote}" — could you please share the exact deadline or target date you have in mind?`;
      case 'content':
        return `You mentioned "${item.quote}" — could you please clarify what content or materials you will provide?`;
      case 'budget':
        return `You mentioned "${item.quote}" — could you please share the budget range you have in mind?`;
      case 'definition_of_done':
        return `You mentioned "${item.quote}" — how will we both agree that the project is finished and ready for handover?`;
      case 'goals':
        return `You mentioned "${item.quote}" — what specific measurable target or outcome are you aiming for?`;
      case 'usability':
        return `You mentioned "${item.quote}" — what specific user flows or ease-of-use expectations matter most?`;
      case 'decision_criteria':
        return `You mentioned "${item.quote}" — could you please share a few preferences or examples so we do not guess the direction?`;
      default:
        return `You mentioned "${item.quote}" for ${topicLower} — could you please clarify what specific deliverables or features you expect?`;
    }
  }

  switch (kind) {
    case 'performance':
      return 'What performance or speed target do you expect (for example, how fast should pages load or by what date should it be ready)?';
    case 'style':
      return SECTION_DEFAULT_QUESTIONS.Style.text;
    case 'timeline':
      return SECTION_DEFAULT_QUESTIONS.Timeline.text;
    case 'content':
      return SECTION_DEFAULT_QUESTIONS['Content provided by'].text;
    case 'budget':
      return SECTION_DEFAULT_QUESTIONS.Budget.text;
    case 'definition_of_done':
      return SECTION_DEFAULT_QUESTIONS['Definition of done'].text;
    case 'goals':
      return 'What specific measurable goal or target result are you aiming for?';
    case 'usability':
      return 'What specific usability or user-flow requirements should the project meet?';
    case 'decision_criteria':
      return 'Could you please share any preferences or guidelines to help make design and technical decisions?';
    case 'pages':
      return 'Could you please let me know which pages or sections need to be included?';
    case 'features':
      return SECTION_DEFAULT_QUESTIONS.Features.text;
    case 'deliverables':
      return SECTION_DEFAULT_QUESTIONS.Deliverables.text;
    case 'project_overview':
      return SECTION_DEFAULT_QUESTIONS['Project overview'].text;
    default:
      return `Could you please clarify the requirements for ${topicLower}?`;
  }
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

    const priority = getQuestionPriority(item);
    const kind = getQuestionKind(item, priority);
    let briefSection = mapTopicToBriefSection(item.topic);
    if (kind === 'style') {
      briefSection = 'Style';
    } else if (kind === 'performance' && !/(feature|function)/i.test(item.topic || '')) {
      briefSection = 'Timeline';
    }
    coveredSections.add(briefSection);

    const text = formatQuestionText(item, priority);
    questions.push({
      id: `q-${item.id || index + 1}`,
      priority,
      priorityLabel: QUESTION_PRIORITIES[priority],
      topic: item.topic,
      quote: item.quote || null,
      questionKind: kind,
      defaultText: text,
      text,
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
    const kind = getQuestionKind({ topic: template.topic, quote: null }, template.priority);
    questions.push({
      id: `q-section-${sectionName.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`,
      priority: template.priority,
      priorityLabel: QUESTION_PRIORITIES[template.priority],
      topic: template.topic,
      quote: null,
      questionKind: kind,
      defaultText: template.text,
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
