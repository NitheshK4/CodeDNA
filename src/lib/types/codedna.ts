export type Language = 'TypeScript' | 'Python' | 'SQL';

export type HealthStatus = 'healthy' | 'attention' | 'at_risk';

export type RiskSeverity = 'low' | 'medium' | 'high' | 'critical';

export type EdgeType = 'imports' | 'calls' | 'api' | 'database';

export type EvidenceType =
  | 'documented'
  | 'inferred'
  | 'not_found';

export interface LanguageStat {
  language: Language;
  percentage: number;
  files: number;
  color: string;
}

export interface HealthFactor {
  id: string;
  label: string;
  score: number;
  maxScore: number;
  status: HealthStatus;
  summary: string;
  targetHref: string;
}

export interface RepositoryBranch {
  id: string;
  name: string;
  commitSha: string;
  lastIndexedAt: string;
  summary: string;
  isDefault?: boolean;
}

export interface RepositoryMeta {
  id: string;
  slug: string;
  name: string;
  owner: string;
  defaultBranch: string;
  branches: RepositoryBranch[];
  isDemo: boolean;
  demoBannerText: string;
  lastIndexedAt: string;
  indexingDurationSec: number;
  stats: {
    files: number;
    modules: number;
    functions: number;
    apis: number;
    databaseTables: number;
    commitsAnalyzed: number;
    healthScore: number;
    confidenceScore: number;
    confidenceBreakdown: {
      label: string;
      weight: string;
      detail: string;
    }[];
  };
  languages: LanguageStat[];
  healthFactors: HealthFactor[];
}

export interface ModuleRecord {
  id: string;
  name: string;
  path: string;
  layer: 'api' | 'domain' | 'infrastructure' | 'packages' | 'analytics' | 'tests';
  language: Language;
  owner: string | null;
  team: string;
  description: string;
  fileCount: number;
  functionCount: number;
  commitCount90d: number;
  health: HealthStatus;
  riskReason?: string;
  publicApis: string[];
  databaseTables: string[];
  testSuites: string[];
  linkedAdrIds: string[];
  position: { x: number; y: number };
}

export interface FileRecord {
  id: string;
  path: string;
  moduleId: string;
  language: Language;
  linesOfCode: number;
  summary: string;
  owner: string | null;
  lastModifiedCommit: string;
}

export interface SymbolRecord {
  id: string;
  name: string;
  signature: string;
  kind: 'function' | 'class' | 'method' | 'endpoint' | 'table';
  filePath: string;
  lineRange: string;
  moduleId: string;
  summary: string;
  publicApi?: boolean;
}

export interface GraphEdge {
  id: string;
  source: string;
  target: string;
  type: EdgeType;
  label: string;
  description: string;
  isCircular?: boolean;
  inCheckoutFlow?: boolean;
}

export interface CommitArchitectureDiff {
  addedModules: string[];
  removedModules: string[];
  changedModules: string[];
  addedEdges: { from: string; to: string; type: EdgeType; reason: string }[];
  removedEdges: { from: string; to: string; type: EdgeType; reason: string }[];
  beforeSummary: string;
  afterSummary: string;
}

export interface CommitRecord {
  sha: string;
  shortSha: string;
  date: string;
  author: string;
  authorRole: string;
  title: string;
  message: string;
  category: 'auth' | 'cache' | 'orders' | 'payments' | 'api' | 'database' | 'reliability';
  tag?: string;
  isMilestone?: boolean;
  milestoneOrder?: number;
  milestoneLabel?: string;
  changedFiles: string[];
  affectedModules: string[];
  affectedTests: string[];
  linkedAdrIds: string[];
  consequence: string;
  inferredImpact: string;
  confidence: 'high' | 'medium';
  diff: CommitArchitectureDiff;
}

export interface WatchlistItem {
  id: string;
  title: string;
  category: 'circular_dependency' | 'high_churn' | 'stale_adr' | 'unowned_module';
  severity: RiskSeverity;
  moduleId: string;
  metric: string;
  summary: string;
  evidenceType: EvidenceType;
  href: string;
}

export interface EvidenceItem {
  id: string;
  title: string;
  kind: 'file' | 'commit' | 'adr' | 'graph_inference';
  reference: string;
  snippet: string;
  evidenceType: EvidenceType;
  href: string;
  author?: string;
  date?: string;
}

export interface RetrievalTraceStep {
  method: 'Vector' | 'Keyword' | 'Graph' | 'Git history';
  used: boolean;
  hits: number;
  latencyMs: number;
  summary: string;
}

export interface AskResponse {
  id: string;
  query: string;
  createdAt: string;
  conclusion: string;
  confidence: 'High' | 'Medium' | 'Low';
  confidenceNote: string;
  assertions: {
    statement: string;
    evidenceType: EvidenceType;
  }[];
  reasoningSteps: string[];
  affectedComponents: {
    name: string;
    moduleId: string;
    role: string;
    href: string;
  }[];
  evidence: EvidenceItem[];
  retrievalTrace: RetrievalTraceStep[];
}

export type ChangeType = 'delete' | 'rename' | 'change_signature' | 'modify_behavior';

export interface ImpactTarget {
  id: string;
  symbolName: string;
  displayLabel: string;
  filePath: string;
  lineRange: string;
  moduleId: string;
  kind: 'function' | 'method' | 'class';
  description: string;
}

export interface ImpactedComponent {
  id: string;
  name: string;
  moduleId: string;
  filePath: string;
  lineRange?: string;
  hopDistance: 1 | 2 | 3;
  severity: RiskSeverity;
  category: 'module' | 'api' | 'database' | 'test';
  whyAffected: string;
  tracePath: string[];
  evidenceType: EvidenceType;
}

export interface ImpactAnalysisResult {
  target: ImpactTarget;
  changeType: ChangeType;
  riskLevel: RiskSeverity;
  riskScore: number;
  summary: string;
  directDependents: ImpactedComponent[];
  transitiveDependents: ImpactedComponent[];
  affectedApis: ImpactedComponent[];
  databaseTouchpoints: ImpactedComponent[];
  affectedTests: ImpactedComponent[];
  prioritizedComponents: ImpactedComponent[];
  recommendations: {
    title: string;
    detail: string;
    priority: 'P0' | 'P1' | 'P2';
  }[];
  layeredGraph: {
    nodes: {
      id: string;
      label: string;
      sublabel: string;
      layer: 0 | 1 | 2 | 3;
      category: 'target' | 'direct' | 'transitive' | 'boundary';
      severity: RiskSeverity;
    }[];
    edges: {
      id: string;
      source: string;
      target: string;
      label: string;
    }[];
  };
}

export interface DecisionRecord {
  id: string;
  code: string;
  title: string;
  status: 'Accepted' | 'Superseded' | 'Needs Review';
  date: string;
  owner: string;
  evidenceQuality: 'High' | 'Medium';
  relatedModules: string[];
  relatedFiles: string[];
  context: string;
  documentedRationale: string;
  alternativesConsidered: {
    option: string;
    pros: string;
    cons: string;
    rejectedReason: string;
  }[];
  consequences: string[];
  laterRelatedCommits: string[];
  timelineHighlightId?: string;
}

export interface UndocumentedDecision {
  id: string;
  title: string;
  detectedFrom: string;
  confidence: 'Medium' | 'Low';
  affectedModules: string[];
  observedPattern: string;
  inferredRationale: string;
  gapWarning: string;
  relatedFiles: string[];
}

export interface OnboardingStep {
  id: string;
  stepNumber: number;
  title: string;
  estimatedMinutes: number;
  summary: string;
  objectives: string[];
  keyTakeaway: string;
  artifacts: {
    label: string;
    detail: string;
    href: string;
    kind: 'architecture' | 'timeline' | 'ask' | 'impact' | 'decisions';
  }[];
}
