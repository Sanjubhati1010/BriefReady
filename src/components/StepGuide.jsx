const STEPS = [
  { number: 1, title: 'Paste the client request', href: '#request-section' },
  { number: 2, title: 'Review what is clear', href: '#review' },
  { number: 3, title: 'Edit the brief', href: '#draft-brief' },
  { number: 4, title: 'Send questions or download', href: '#questions-for-client' },
];

export function StepGuide({ currentStep }) {
  return (
    <nav className="card step-guide" aria-label="4-step workflow guide">
      <ol className="step-guide-list">
        {STEPS.map((step) => {
          const isCurrent = step.number === currentStep;
          const isCompleted = step.number < currentStep;

          return (
            <li
              key={step.number}
              className={`step-guide-item${
                isCurrent
                  ? ' step-guide-item--current'
                  : isCompleted
                    ? ' step-guide-item--done'
                    : ''
              }`}
            >
              <a
                href={step.href}
                className="step-guide-link"
                aria-current={isCurrent ? 'step' : undefined}
              >
                <span className="step-guide-badge" aria-hidden="true">
                  {isCompleted ? '✓' : step.number}
                </span>
                <span className="step-guide-text">
                  <span className="step-guide-title">
                    {step.number}. {step.title}
                  </span>
                  <span className="step-guide-state">
                    {isCurrent ? 'Current step' : isCompleted ? 'Done' : 'Next'}
                  </span>
                </span>
              </a>
            </li>
          );
        })}
      </ol>
    </nav>
  );
}
