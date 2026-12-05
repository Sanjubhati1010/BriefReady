export const MIN_REQUEST_CHARS = 10;
export const MAX_REQUEST_CHARS = 4000;
export const EXAMPLE_REQUEST = 'Ek mast sa gym ka poster bana do.';

export const REQUEST_STATUSES = [
  {
    key: 'confirmed',
    label: 'Confirmed',
    symbol: '✓',
    description: 'Explicitly stated in the client request.',
  },
  {
    key: 'unclear',
    label: 'Unclear',
    symbol: '?',
    description: 'Mentioned vaguely or open to interpretation.',
  },
  {
    key: 'missing',
    label: 'Missing',
    symbol: '!',
    description: 'Important detail not provided by the client.',
  },
];

export const PLACEHOLDER_SECTIONS = [
  {
    id: 'review',
    title: 'Review',
    type: 'list',
    emptyText: 'No review points yet. Confirmed, unclear, and missing details will appear here after analysis.',
  },
  {
    id: 'draft-brief',
    title: 'Draft brief',
    type: 'block',
    emptyText: 'No draft brief yet. An editable summary built strictly from the client request will appear here.',
  },
  {
    id: 'deliverables-checklist',
    title: 'Deliverables checklist',
    type: 'block',
    emptyText: 'No deliverables listed yet. Only deliverables explicitly requested by the client will appear here.',
  },
  {
    id: 'questions-for-client',
    title: 'Questions for the client',
    type: 'block',
    emptyText: 'No client questions yet. Questions to clarify unclear or missing items will appear here.',
  },
];
