import type {
  AskResponse,
  CommitRecord,
  DecisionRecord,
  ImpactAnalysisResult,
  UndocumentedDecision,
} from '@/lib/types/codedna';

/** Collapses multiline whitespace to preserve single-line Markdown headings and list items. */
export function sanitizeMarkdownLine(value: string): string {
  return value.replace(/\s+/g, ' ').trim();
}

/** Strips unsafe path separators and control characters from download filenames. */
export function sanitizeDownloadFilename(filename: string): string {
  const base = filename
    .split(/[\\/]/)
    .pop()
    ?.replace(/[\u0000-\u001F\u007F<>:"|?*]/g, '_')
    .replace(/^\.+/, '')
    .trim();
  return base || 'codedna-export.txt';
}

export interface TimelineDiffReportInput {
  fromCommit: CommitRecord;
  toCommit: CommitRecord;
  commitCount: number;
  addedModules: string[];
  removedModules: string[];
  changedModules: string[];
  addedEdges: CommitRecord['diff']['addedEdges'];
  removedEdges: CommitRecord['diff']['removedEdges'];
}

/**
 * Formats an ImpactAnalysisResult into a structured Markdown briefing
 * suitable for PR descriptions or incident reviews.
 */
export function formatImpactReportMarkdown(result: ImpactAnalysisResult): string {
  const apiLabel = `${result.affectedApis.length} ${result.affectedApis.length === 1 ? 'API' : 'APIs'}`;
  const dbLabel = `${result.databaseTouchpoints.length} ${result.databaseTouchpoints.length === 1 ? 'DB table' : 'DB tables'}`;
  const boundaryItems = [...result.affectedApis, ...result.databaseTouchpoints];

  const lines: string[] = [
    `# Blast Radius Report: ${sanitizeMarkdownLine(result.target.symbolName)}`,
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
            `- **[${item.severity.toUpperCase()}]** \`${sanitizeMarkdownLine(item.name)}\` (\`${item.filePath}${item.lineRange ? `:${item.lineRange}` : ''}\`) — ${sanitizeMarkdownLine(item.whyAffected)}`
        )
      : ['- None']),
    '',
    `## Transitive Dependents (${result.transitiveDependents.length})`,
    ...(result.transitiveDependents.length > 0
      ? result.transitiveDependents.map(
          (item) =>
            `- **[${item.severity.toUpperCase()}]** \`${sanitizeMarkdownLine(item.name)}\` (\`${item.filePath}${item.lineRange ? `:${item.lineRange}` : ''}\`) — ${sanitizeMarkdownLine(item.whyAffected)}`
        )
      : ['- None']),
    '',
    `## API & Database Boundaries (${apiLabel}, ${dbLabel})`,
    ...(boundaryItems.length > 0
      ? boundaryItems.map(
          (item) =>
            `- \`${sanitizeMarkdownLine(item.name)}\`: ${sanitizeMarkdownLine(item.whyAffected)}`
        )
      : ['- None']),
    '',
    `## Required Tests (${result.affectedTests.length})`,
    ...(result.affectedTests.length > 0
      ? result.affectedTests.map((t) => `- \`${sanitizeMarkdownLine(t.name)}\``)
      : ['- None']),
    '',
    '## Migration & Verification Plan',
    ...(result.recommendations.length > 0
      ? result.recommendations.map(
          (rec) =>
            `- **${rec.priority} · ${sanitizeMarkdownLine(rec.title)}:** ${sanitizeMarkdownLine(rec.detail)}`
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
    `# ${sanitizeMarkdownLine(decision.code)}: ${sanitizeMarkdownLine(decision.title)}`,
    '',
    `- **Status:** ${decision.status}`,
    `- **Date:** ${decision.date}`,
    `- **Owner:** ${sanitizeMarkdownLine(decision.owner)}`,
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
          `### ${sanitizeMarkdownLine(alt.option)}`,
          `- **Pros:** ${sanitizeMarkdownLine(alt.pros)}`,
          `- **Cons:** ${sanitizeMarkdownLine(alt.cons)}`,
          `- **Why rejected:** ${sanitizeMarkdownLine(alt.rejectedReason)}`,
          '',
        ])
      : ['- None documented', '']),
    '## Consequences',
    ...(decision.consequences.length > 0
      ? decision.consequences.map((item) => `- ${sanitizeMarkdownLine(item)}`)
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
    `# ${code}: ${sanitizeMarkdownLine(item.title)}`,
    '',
    '- **Status:** Proposed (Drafted from CodeDNA static/history inference — owner review required)',
    '- **Date:** Draft (pending owner review)',
    '- **Owner:** TBD — assign module owner',
    `- **Confidence:** ${item.confidence}`,
    `- **Detected From:** ${sanitizeMarkdownLine(item.detectedFrom)}`,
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
  const headingQuery = sanitizeMarkdownLine(response.query);
  const lines: string[] = [
    `# CodeDNA Architecture Answer: ${headingQuery}`,
    '',
    `- **Confidence:** ${response.confidence}`,
    `- **Note:** ${sanitizeMarkdownLine(response.confidenceNote)}`,
    '',
    '## Conclusion',
    response.conclusion,
    '',
    '## Statement Provenance',
    ...(response.assertions.length > 0
      ? response.assertions.map(
          (a) => `- [${a.evidenceType.toUpperCase()}] ${sanitizeMarkdownLine(a.statement)}`
        )
      : ['- None']),
    '',
    '## Reasoning Steps',
    ...(response.reasoningSteps.length > 0
      ? response.reasoningSteps.map(
          (step, idx) => `${idx + 1}. ${sanitizeMarkdownLine(step)}`
        )
      : ['- None']),
    '',
    `## Affected Components (${response.affectedComponents.length})`,
    ...(response.affectedComponents.length > 0
      ? response.affectedComponents.map(
          (comp) =>
            `- \`${sanitizeMarkdownLine(comp.name)}\` (${comp.moduleId}) — ${sanitizeMarkdownLine(comp.role)}`
        )
      : ['- None']),
    '',
    `## Source Evidence (${response.evidence.length})`,
    ...(response.evidence.length > 0
      ? response.evidence.map(
          (ev) =>
            `- **${sanitizeMarkdownLine(ev.title)}** (\`${sanitizeMarkdownLine(ev.reference)}\`, ${ev.evidenceType}): ${sanitizeMarkdownLine(ev.snippet)}`
        )
      : ['- None found in seeded snapshot.']),
  ];

  return lines.join('\n');
}

/**
 * Formats a single timeline CommitRecord into a structured Markdown changelog briefing.
 */
export function formatCommitMarkdown(commit: CommitRecord): string {
  const lines: string[] = [
    `# Commit ${commit.shortSha}: ${sanitizeMarkdownLine(commit.title)}`,
    '',
    `- **SHA:** \`${commit.sha}\``,
    `- **Date:** ${commit.date}`,
    `- **Author:** ${sanitizeMarkdownLine(commit.author)} (${sanitizeMarkdownLine(commit.authorRole)})`,
    `- **Category:** \`${commit.category}\`${commit.tag ? ` · **Tag:** \`${commit.tag}\`` : ''}`,
    `- **Confidence:** ${commit.confidence.toUpperCase()}`,
    '',
    '## Commit Message',
    `> ${sanitizeMarkdownLine(commit.message)}`,
    '',
    '## Architectural Impact',
    `- **[DOCUMENTED Consequence]** ${sanitizeMarkdownLine(commit.consequence)}`,
    `- **[INFERRED Graph & Churn]** ${sanitizeMarkdownLine(commit.inferredImpact)}`,
    '',
    '## State Transition',
    `- **Before:** ${sanitizeMarkdownLine(commit.diff.beforeSummary)}`,
    `- **After:** ${sanitizeMarkdownLine(commit.diff.afterSummary)}`,
    '',
    `## Dependency Transitions (${commit.diff.addedEdges.length + commit.diff.removedEdges.length})`,
    ...(commit.diff.addedEdges.length === 0 && commit.diff.removedEdges.length === 0
      ? ['- None']
      : [
          ...commit.diff.addedEdges.map(
            (e) => `+ \`${e.from} -> ${e.to}\` (${e.type}): ${sanitizeMarkdownLine(e.reason)}`
          ),
          ...commit.diff.removedEdges.map(
            (e) => `- \`${e.from} x ${e.to}\` (${e.type}): ${sanitizeMarkdownLine(e.reason)}`
          ),
        ]),
    '',
    `## Changed Files (${commit.changedFiles.length})`,
    ...(commit.changedFiles.length > 0
      ? commit.changedFiles.map((f) => `- \`${f}\``)
      : ['- None']),
    '',
    `## Affected Tests (${commit.affectedTests.length})`,
    ...(commit.affectedTests.length > 0
      ? commit.affectedTests.map((t) => `- \`${t}\``)
      : ['- None']),
  ];

  return lines.join('\n');
}

/**
 * Formats a side-by-side chronological architecture comparison diff into Markdown.
 */
export function formatTimelineDiffMarkdown(diff: TimelineDiffReportInput): string {
  const lines: string[] = [
    `# Architecture Diff: ${diff.fromCommit.shortSha} → ${diff.toCommit.shortSha}`,
    '',
    `- **Baseline:** \`${diff.fromCommit.shortSha}\` (${diff.fromCommit.date}) — ${sanitizeMarkdownLine(diff.fromCommit.title)}`,
    `- **Target:** \`${diff.toCommit.shortSha}\` (${diff.toCommit.date}) — ${sanitizeMarkdownLine(diff.toCommit.title)}`,
    `- **Transitions:** ${diff.commitCount}`,
    '',
    '## State Summaries',
    `- **Before (${diff.fromCommit.shortSha}):** ${sanitizeMarkdownLine(diff.fromCommit.diff.afterSummary)}`,
    `- **After (${diff.toCommit.shortSha}):** ${sanitizeMarkdownLine(diff.toCommit.diff.afterSummary)}`,
    '',
    `## Added Modules (${diff.addedModules.length})`,
    ...(diff.addedModules.length > 0
      ? diff.addedModules.map((m) => `- \`${m}\``)
      : ['- None']),
    '',
    `## Removed Modules (${diff.removedModules.length})`,
    ...(diff.removedModules.length > 0
      ? diff.removedModules.map((m) => `- \`${m}\``)
      : ['- None']),
    '',
    `## Modified Modules (${diff.changedModules.length})`,
    ...(diff.changedModules.length > 0
      ? diff.changedModules.map((m) => `- \`${m}\``)
      : ['- None']),
    '',
    `## Edge Transitions (${diff.addedEdges.length + diff.removedEdges.length})`,
    ...(diff.addedEdges.length === 0 && diff.removedEdges.length === 0
      ? ['- None']
      : [
          ...diff.addedEdges.map(
            (e) => `+ \`${e.from} -> ${e.to}\` (${e.type}): ${sanitizeMarkdownLine(e.reason)}`
          ),
          ...diff.removedEdges.map(
            (e) => `- \`${e.from} x ${e.to}\` (${e.type}): ${sanitizeMarkdownLine(e.reason)}`
          ),
        ]),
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
  anchor.download = sanitizeDownloadFilename(filename);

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
