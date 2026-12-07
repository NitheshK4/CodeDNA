import type {
  AskResponse,
  DecisionRecord,
  ImpactAnalysisResult,
  UndocumentedDecision,
} from '@/lib/types/codedna';

/**
 * Formats an ImpactAnalysisResult into a structured Markdown briefing
 * suitable for PR descriptions or incident reviews.
 */
export function formatImpactReportMarkdown(result: ImpactAnalysisResult): string {
  const apiLabel = `${result.affectedApis.length} ${result.affectedApis.length === 1 ? 'API' : 'APIs'}`;
  const dbLabel = `${result.databaseTouchpoints.length} ${result.databaseTouchpoints.length === 1 ? 'DB table' : 'DB tables'}`;
  const boundaryItems = [...result.affectedApis, ...result.databaseTouchpoints];

  const lines: string[] = [
    `# Blast Radius Report: ${result.target.symbolName}`,
    '',
    `- **File:** \`${result.target.filePath}:${result.target.lineRange}\``,
    `- **Proposed Change:** \`${result.changeType}\``,
    `- **Risk Score:** ${result.riskScore}/100 (${result.riskLevel.toUpperCase()})`,
    '',
    result.summary,
    '',
    `## Direct Dependents (${result.directDependents.length})`,
    ...(result.directDependents.length > 0
      ? result.directDependents.map(
          (item) =>
            `- **[${item.severity.toUpperCase()}]** \`${item.name}\` (\`${item.filePath}${item.lineRange ? `:${item.lineRange}` : ''}\`) — ${item.whyAffected}`
        )
      : ['- None']),
    '',
    `## Transitive Dependents (${result.transitiveDependents.length})`,
    ...(result.transitiveDependents.length > 0
      ? result.transitiveDependents.map(
          (item) =>
            `- **[${item.severity.toUpperCase()}]** \`${item.name}\` (\`${item.filePath}${item.lineRange ? `:${item.lineRange}` : ''}\`) — ${item.whyAffected}`
        )
      : ['- None']),
    '',
    `## API & Database Boundaries (${apiLabel}, ${dbLabel})`,
    ...(boundaryItems.length > 0
      ? boundaryItems.map((item) => `- \`${item.name}\`: ${item.whyAffected}`)
      : ['- None']),
    '',
    `## Required Tests (${result.affectedTests.length})`,
    ...(result.affectedTests.length > 0
      ? result.affectedTests.map((t) => `- \`${t.name}\``)
      : ['- None']),
    '',
    '## Migration & Verification Plan',
    ...(result.recommendations.length > 0
      ? result.recommendations.map(
          (rec) => `- **${rec.priority} · ${rec.title}:** ${rec.detail}`
        )
      : ['- None']),
  ];

  return lines.join('\n');
}

/**
 * Formats a documented Architecture Decision Record (ADR) into clean Markdown.
 */
export function formatDecisionMarkdown(decision: DecisionRecord): string {
  const relatedModules =
    decision.relatedModules.length > 0
      ? decision.relatedModules.map((m) => `\`${m}\``).join(', ')
      : 'None';

  const lines: string[] = [
    `# ${decision.code}: ${decision.title}`,
    '',
    `- **Status:** ${decision.status}`,
    `- **Date:** ${decision.date}`,
    `- **Owner:** ${decision.owner}`,
    `- **Evidence Quality:** ${decision.evidenceQuality}`,
    `- **Related Modules:** ${relatedModules}`,
    '',
    '## Context',
    decision.context,
    '',
    '## Decision & Documented Rationale',
    decision.documentedRationale,
    '',
    '## Alternatives Considered',
    ...(decision.alternativesConsidered.length > 0
      ? decision.alternativesConsidered.flatMap((alt) => [
          `### ${alt.option}`,
          `- **Pros:** ${alt.pros}`,
          `- **Cons:** ${alt.cons}`,
          `- **Why rejected:** ${alt.rejectedReason}`,
          '',
        ])
      : ['- None documented', '']),
    '## Consequences',
    ...(decision.consequences.length > 0
      ? decision.consequences.map((item) => `- ${item}`)
      : ['- None documented']),
    '',
    '## Related Files',
    ...(decision.relatedFiles.length > 0
      ? decision.relatedFiles.map((file) => `- \`${file}\``)
      : ['- None listed']),
    '',
    '## Later Related Commits',
    ...(decision.laterRelatedCommits.length > 0
      ? decision.laterRelatedCommits.map((sha) => `- \`${sha}\``)
      : ['- None recorded']),
  ];

  return lines.join('\n');
}

/**
 * Generates an ADR draft from an inferred undocumented convention, explicitly
 * marking inferred fields for human owner verification.
 */
export function draftAdrFromUndocumented(
  item: UndocumentedDecision,
  nextNumber = 6
): string {
  const safeNum =
    Number.isFinite(nextNumber) && nextNumber >= 1 ? Math.floor(nextNumber) : 6;
  const code = `ADR-${String(safeNum).padStart(3, '0')}`;
  const affected =
    item.affectedModules.length > 0
      ? item.affectedModules.map((m) => `\`${m}\``).join(', ')
      : 'None';

  return [
    `# ${code}: ${item.title}`,
    '',
    '- **Status:** Proposed (Drafted from CodeDNA static/history inference — owner review required)',
    '- **Date:** Draft (pending owner review)',
    '- **Owner:** TBD — assign module owner',
    `- **Confidence:** ${item.confidence}`,
    `- **Detected From:** ${item.detectedFrom}`,
    `- **Affected Modules:** ${affected}`,
    '',
    '## Context & Observed Pattern',
    item.observedPattern,
    '',
    '## Inferred Rationale (Verify Before Accepting)',
    item.inferredRationale,
    '',
    '## Open Documentation Gap',
    item.gapWarning,
    '',
    '## Consequences (To Verify)',
    '- Confirm operational invariants, failure behavior, and ownership with the responsible team.',
    '',
    '## Related Files',
    ...(item.relatedFiles.length > 0
      ? item.relatedFiles.map((file) => `- \`${file}\``)
      : ['- None listed']),
  ].join('\n');
}

/**
 * Formats an AskResponse into a grounded Markdown briefing preserving
 * explicit provenance tags for every assertion.
 */
export function formatAskBriefingMarkdown(response: AskResponse): string {
  const headingQuery = response.query.replace(/\s+/g, ' ').trim();
  const lines: string[] = [
    `# CodeDNA Architecture Answer: ${headingQuery}`,
    '',
    `- **Confidence:** ${response.confidence}`,
    `- **Note:** ${response.confidenceNote}`,
    '',
    '## Conclusion',
    response.conclusion,
    '',
    '## Statement Provenance',
    ...(response.assertions.length > 0
      ? response.assertions.map(
          (a) => `- [${a.evidenceType.toUpperCase()}] ${a.statement}`
        )
      : ['- None']),
    '',
    '## Reasoning Steps',
    ...(response.reasoningSteps.length > 0
      ? response.reasoningSteps.map((step, idx) => `${idx + 1}. ${step}`)
      : ['- None']),
    '',
    `## Affected Components (${response.affectedComponents.length})`,
    ...(response.affectedComponents.length > 0
      ? response.affectedComponents.map(
          (comp) => `- \`${comp.name}\` (${comp.moduleId}) — ${comp.role}`
        )
      : ['- None']),
    '',
    `## Source Evidence (${response.evidence.length})`,
    ...(response.evidence.length > 0
      ? response.evidence.map(
          (ev) =>
            `- **${ev.title}** (\`${ev.reference}\`, ${ev.evidenceType}): ${ev.snippet}`
        )
      : ['- None found in seeded snapshot.']),
  ];

  return lines.join('\n');
}

/**
 * Triggers a client-side file download for generated Markdown or JSON artifacts.
 */
export function triggerTextDownload(
  filename: string,
  content: string,
  mimeType = 'text/plain;charset=utf-8'
): boolean {
  if (typeof window === 'undefined' || typeof document === 'undefined') {
    return false;
  }

  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;

  try {
    document.body.append(anchor);
    anchor.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    return true;
  } catch {
    URL.revokeObjectURL(url);
    return false;
  } finally {
    anchor.remove();
  }
}
