import { ReviewSection } from './ReviewSection.jsx';
import { ClientReplyForm } from './ClientReplyForm.jsx';
import { DraftBriefSection } from './DraftBriefSection.jsx';
import { DeliverablesChecklistSection } from './DeliverablesChecklistSection.jsx';
import { QuestionsSection } from './QuestionsSection.jsx';
import { ExportSection } from './ExportSection.jsx';

export function PlaceholderSections({
  analysisItems,
  analysedText,
  mergedReplyText,
  vagueMatches,
  replyVagueMatches,
  correctedCount,
  replyText,
  onReplyChange,
  onMergeSubmit,
  replyValidationError,
  mergeApiError,
  mergeStatusMessage,
  isMerging,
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
        clientReply={mergedReplyText}
        vagueMatches={vagueMatches}
        replyVagueMatches={replyVagueMatches}
        correctedCount={correctedCount}
        isLoading={isLoading}
        errorMessage={errorMessage}
      />

      {hasResults && !isLoading && (
        <ClientReplyForm
          replyText={replyText}
          onReplyChange={onReplyChange}
          onSubmit={onMergeSubmit}
          validationError={replyValidationError}
          apiError={mergeApiError}
          statusMessage={mergeStatusMessage}
          isMerging={isMerging}
          isAnalysing={isLoading}
        />
      )}

      <DraftBriefSection
        briefText={draftBriefText}
        onChange={onDraftBriefChange}
        isLoading={isLoading || isMerging}
        hasResults={hasResults}
        errorMessage={errorMessage}
      />

      <DeliverablesChecklistSection
        items={checklistItems}
        onToggle={onToggleChecklistItem}
        onTextChange={onChangeChecklistText}
        onAdd={onAddChecklistItem}
        onRemove={onRemoveChecklistItem}
        isLoading={isLoading || isMerging}
        hasResults={hasResults}
        errorMessage={errorMessage}
      />

      <QuestionsSection
        questions={clientQuestions}
        onQuestionChange={onChangeQuestionText}
        isLoading={isLoading || isMerging}
        hasResults={hasResults}
        errorMessage={errorMessage}
      />

      {hasResults && !isLoading && !isMerging && (
        <ExportSection
          draftBriefText={draftBriefText}
          checklistItems={checklistItems}
          clientQuestions={clientQuestions}
          originalRequest={analysedText}
          clientReply={mergedReplyText}
        />
      )}
    </div>
  );
}
