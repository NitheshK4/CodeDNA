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
    ...result.directDependents.map(
      (item) => `- **[${item.severity.toUpperCase()}]** \`${item.name}\` — ${item.whyAffected}`
    ),
    '',
    `## Transitive Dependents (${result.transitiveDependents.length})`,
    ...result.transitiveDependents.map(
      (item) => `- **[${item.severity.toUpperCase()}]** \`${item.name}\` — ${item.whyAffected}`
    ),
    '',
    `## API & Database Boundaries (${result.affectedApis.length} APIs, ${result.databaseTouchpoints.length} DB tables)`,
    ...[...result.affectedApis, ...result.databaseTouchpoints].map(
      (item) => `- \`${item.name}\`: ${item.whyAffected}`
    ),
    '',
    `## Required Tests (${result.affectedTests.length})`,
    ...result.affectedTests.map((t) => `- \`${t.name}\``),
    '',
    '## Migration & Verification Plan',
    ...result.recommendations.map(
      (rec) => `- **${rec.priority} · ${rec.title}:** ${rec.detail}`
    ),
  ];

  return lines.join('\n');
}

/**
 * Formats a documented Architecture Decision Record (ADR) into clean Markdown.
 */
export function formatDecisionMarkdown(decision: DecisionRecord): string {
  const lines: string[] = [
    `# ${decision.code}: ${decision.title}`,
    '',
    `- **Status:** ${decision.status}`,
    `- **Date:** ${decision.date}`,
    `- **Owner:** ${decision.owner}`,
    `- **Evidence Quality:** ${decision.evidenceQuality}`,
    `- **Related Modules:** ${decision.relatedModules.map((m) => `\`${m}\``).join(', ')}`,
    '',
    '## Context',
    decision.context,
    '',
    '## Decision & Documented Rationale',
    decision.documentedRationale,
    '',
    '## Alternatives Considered',
    ...decision.alternativesConsidered.flatMap((alt) => [
      `### ${alt.option}`,
      `- **Pros:** ${alt.pros}`,
      `- **Cons:** ${alt.cons}`,
      `- **Why rejected:** ${alt.rejectedReason}`,
      '',
    ]),
    '## Consequences',
    ...decision.consequences.map((item) => `- ${item}`),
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
  const code = `ADR-${String(nextNumber).padStart(3, '0')}`;
  return [
    `# ${code}: ${item.title}`,
    '',
    '- **Status:** Proposed (Drafted from CodeDNA static/history inference — owner review required)',
    `- **Confidence:** ${item.confidence}`,
    `- **Detected From:** ${item.detectedFrom}`,
    `- **Affected Modules:** ${item.affectedModules.map((m) => `\`${m}\``).join(', ')}`,
    '',
    '## Observed Pattern',
    item.observedPattern,
    '',
    '## Inferred Rationale (Verify Before Accepting)',
    item.inferredRationale,
    '',
    '## Open Documentation Gap',
    item.gapWarning,
    '',
    '## Related Files',
    ...item.relatedFiles.map((file) => `- \`${file}\``),
  ].join('\n');
}

/**
 * Formats an AskResponse into a grounded Markdown briefing preserving
 * explicit provenance tags for every assertion.
 */
export function formatAskBriefingMarkdown(response: AskResponse): string {
  const lines: string[] = [
    `# CodeDNA Architecture Answer: ${response.query}`,
    '',
    `- **Confidence:** ${response.confidence}`,
    `- **Note:** ${response.confidenceNote}`,
    '',
    '## Conclusion',
    response.conclusion,
    '',
    '## Statement Provenance',
    ...response.assertions.map(
      (a) => `- [${a.evidenceType.toUpperCase()}] ${a.statement}`
    ),
    '',
    `## Source Evidence (${response.evidence.length})`,
    ...response.evidence.map(
      (ev) => `- **${ev.title}** (\`${ev.reference}\`, ${ev.evidenceType}): ${ev.snippet}`
    ),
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
): void {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  document.body.append(anchor);
  anchor.click();
  anchor.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}
