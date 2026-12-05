import { ReviewSection } from './ReviewSection.jsx';
import { DraftBriefSection } from './DraftBriefSection.jsx';
import { DeliverablesChecklistSection } from './DeliverablesChecklistSection.jsx';
import { QuestionsSection } from './QuestionsSection.jsx';

export function PlaceholderSections({
  analysisItems,
  analysedText,
  vagueMatches,
  correctedCount,
  draftBriefText,
  onDraftBriefChange,
  checklistItems,
  onToggleChecklistItem,
  onChangeChecklistText,
  onAddChecklistItem,
  onRemoveChecklistItem,
  clientQuestions,
  onChangeQuestionText,
  isLoading,
  errorMessage,
}) {
  const hasResults = Array.isArray(analysisItems);

  return (
    <div className="results-stack" aria-label="Analysis output sections">
      <ReviewSection
        items={analysisItems}
        originalText={analysedText}
        vagueMatches={vagueMatches}
        correctedCount={correctedCount}
        isLoading={isLoading}
        errorMessage={errorMessage}
      />

      <DraftBriefSection
        briefText={draftBriefText}
        onChange={onDraftBriefChange}
        isLoading={isLoading}
        hasResults={hasResults}
        errorMessage={errorMessage}
      />

      <DeliverablesChecklistSection
        items={checklistItems}
        onToggle={onToggleChecklistItem}
        onTextChange={onChangeChecklistText}
        onAdd={onAddChecklistItem}
        onRemove={onRemoveChecklistItem}
        isLoading={isLoading}
        hasResults={hasResults}
        errorMessage={errorMessage}
      />

      <QuestionsSection
        questions={clientQuestions}
        onQuestionChange={onChangeQuestionText}
        isLoading={isLoading}
        hasResults={hasResults}
        errorMessage={errorMessage}
      />
    </div>
  );
}
