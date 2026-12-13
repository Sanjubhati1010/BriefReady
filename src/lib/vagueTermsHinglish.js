/**
 * Roman-script Hinglish vague words and phrases commonly found in client requests.
 * Ordered with multi-word phrases first so shorter words inside them are not double-flagged.
 */
export const HINGLISH_VAGUE_TERM_RULES = [
  {
    terms: [
      'tum dekh lo',
      'aap dekh lo',
      'khud dekh lo',
      'apne hisab se',
      'apne hisaab se',
    ],
    topic: 'Decision criteria',
    reason: 'delegates creative or technical decisions without clear criteria',
  },
  {
    terms: ['followers aur sales badha', 'sales badha do', 'followers badha do', 'badha do'],
    topic: 'Goals',
    reason: 'vague growth outcome with no measurable target, channel plan, or deliverables',
  },
  {
    terms: ['zyada nahi', 'zyada nhi'],
    topic: 'Scope',
    reason: 'no measurable upper limit on work or budget',
  },
  {
    terms: ['kuch bhi', 'kuch achha', 'kuch accha'],
    topic: 'Scope',
    reason: 'leaves the choice completely open without requirements',
  },
  {
    terms: ['jitna jaldi ho sake', 'jaldi se', 'tezi se'],
    topic: 'Timeline',
    reason: 'no specific deadline or target delivery date',
  },
  {
    terms: ['simple si', 'simple sa'],
    topic: 'Style & Scope',
    reason: 'subjective Hinglish phrase with no concrete scope or reference',
  },
  {
    terms: ['kam budget', 'kam paise'],
    topic: 'Budget',
    reason: 'unspecified budget limit; confirm an exact range',
  },
  {
    terms: [
      'mast',
      'achha',
      'achhi',
      'acchi',
      'accha',
      'acha',
      'badhiya',
      'badiya',
      'zabardast',
      'shaandaar',
      'shandaar',
      'sundar',
      'pyara',
      'pyari',
    ],
    topic: 'Style',
    reason: 'subjective praise word with no measurable design criteria',
  },
  {
    terms: ['jaldi', 'fatafat', 'turant', 'tez'],
    topic: 'Timeline',
    reason: 'no measurable deadline or target delivery date',
  },
  {
    terms: ['thoda', 'thodi', 'zyada', 'wagaira', 'wagerah', 'vagera', 'vagerah'],
    topic: 'Scope',
    reason: 'vague quantity or scope qualifier with no defined boundaries',
  },
  {
    terms: ['sasta', 'sasti', 'saste'],
    topic: 'Budget',
    reason: 'unspecified price expectation without a concrete budget range',
  },
  {
    terms: ['type', 'sa', 'si'],
    topic: 'Style',
    reason: 'Hinglish style softener or qualifier with no concrete reference',
  },
];
