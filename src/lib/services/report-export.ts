import type { ImpactAnalysisResult } from '@/lib/types/codedna';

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
