export function DeliverablesChecklistSection({
  items,
  onToggle,
  onTextChange,
  onAdd,
  onRemove,
  isLoading,
  hasResults,
  errorMessage,
}) {
  const checkedCount = Array.isArray(items)
    ? items.filter((item) => item.checked).length
    : 0;
  const totalCount = Array.isArray(items) ? items.length : 0;

  const badgeText = isLoading
    ? 'Analysing…'
    : hasResults
      ? `${checkedCount} / ${totalCount} checked`
      : 'Empty';

  return (
    <section
      id="deliverables-checklist"
      className="card output-section"
      aria-labelledby="deliverables-checklist-heading"
      aria-busy={isLoading ? 'true' : 'false'}
    >
      <div className="section-header">
        <div className="section-title-group">
          <h2 id="deliverables-checklist-heading" className="section-title">
            Deliverables checklist
          </h2>
          <span className="section-badge">{badgeText}</span>
        </div>

        {hasResults && !isLoading && (
          <button type="button" className="secondary-button" onClick={onAdd}>
            + Add item
          </button>
        )}
      </div>

      <p className="section-helper">
        Lists confirmed deliverables and unresolved items marked &ldquo;To be confirmed&rdquo;. Tick completed items, edit text, or add deliverables before sharing.
      </p>

      {isLoading && (
        <div className="placeholder-box" role="status" aria-live="polite">
          <p className="placeholder-empty">Preparing deliverables checklist…</p>
        </div>
      )}

      {!isLoading && !hasResults && errorMessage && (
        <div className="placeholder-box placeholder-box--error" role="status">
          <p className="placeholder-empty">
            Deliverables checklist is unavailable until the request is analysed successfully.
          </p>
        </div>
      )}

      {!isLoading && !hasResults && !errorMessage && (
        <div className="placeholder-box">
          <p className="placeholder-empty">
            No deliverables listed yet. Confirmed deliverables and unresolved items will appear here after analysis.
          </p>
        </div>
      )}

      {!isLoading && hasResults && (
        <div className="editable-section-body section-reveal">
          <p className="helper-label">
            Check off agreed items or edit the text directly. Unresolved items are marked &ldquo;To be confirmed&rdquo;.
          </p>
          <ul className="checklist-list" aria-label="Editable deliverables checklist">
            {items.map((item, index) => {
              const isUnresolved =
                item.status === 'tbc' || /to be confirmed/i.test(item.text);

              return (
                <li key={item.id} className="checklist-row">
                  <input
                    id={`checklist-check-${item.id}`}
                    type="checkbox"
                    className="checklist-checkbox"
                    checked={item.checked}
                    onChange={() => onToggle(item.id)}
                    aria-label={`Mark deliverable ${index + 1} as complete`}
                  />

                  <input
                    type="text"
                    className={`checklist-input${item.checked ? ' checklist-input--checked' : ''}`}
                    value={item.text}
                    onChange={(event) => onTextChange(item.id, event.target.value)}
                    aria-label={`Deliverable ${index + 1} description`}
                  />

                  <span
                    className={`checklist-tag ${
                      isUnresolved ? 'status-tag--unclear' : 'status-tag--confirmed'
                    }`}
                  >
                    <span aria-hidden="true">{isUnresolved ? '? ' : '✓ '}</span>
                    {isUnresolved ? 'To be confirmed' : 'Confirmed'}
                  </span>

                  <button
                    type="button"
                    className="icon-remove-button"
                    onClick={() => onRemove(item.id)}
                    aria-label={`Remove deliverable ${index + 1}`}
                  >
                    Remove
                  </button>
                </li>
              );
            })}
          </ul>
        </div>
      )}
    </section>
  );
}
