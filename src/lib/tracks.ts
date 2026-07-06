import type { Subject, TrackId } from './types';

export interface TrackMeta {
  id: TrackId;
  label: string;
  emoji: string;
  blurb: string;
  group: 'Government exams' | 'Tech';
  /** Phase/section chips — restrict topics & quizzes to one subject. */
  subjects: Subject[];
}

const IT_PK: Subject[] = [
  { label: 'DSA & Programming', scope: 'Professional knowledge: data structures, algorithms, programming concepts' },
  { label: 'DBMS & SQL', scope: 'Professional knowledge: DBMS, normalization, SQL queries, transactions' },
  { label: 'Networks', scope: 'Professional knowledge: computer networks, OSI/TCP-IP, subnetting, devices' },
  { label: 'OS', scope: 'Professional knowledge: operating systems, processes, memory, scheduling' },
  { label: 'Security', scope: 'Professional knowledge: information & cybersecurity, cryptography, attacks, firewalls' },
  { label: 'Software Engg', scope: 'Professional knowledge: software engineering, SDLC, agile, testing' },
];

export const TRACKS: TrackMeta[] = [
  {
    id: 'sebi',
    label: 'SEBI Gr A (IT)',
    emoji: '📈',
    blurb: 'IT Officer stream · Phase 1 & 2',
    group: 'Government exams',
    subjects: [
      { label: 'P1 · Quant', scope: 'Phase 1 Paper 1: Quantitative Aptitude (arithmetic, DI, series, percentages)' },
      { label: 'P1 · Reasoning', scope: 'Phase 1 Paper 1: Reasoning ability (puzzles, seating, syllogisms, coding-decoding)' },
      { label: 'P1 · English', scope: 'Phase 1 Paper 1: English language (RC, grammar, vocabulary, para-jumbles)' },
      { label: 'P1 · Gen Awareness', scope: 'Phase 1 Paper 1: General awareness with financial-sector focus (RBI, SEBI, markets, current affairs)' },
      ...IT_PK.map((s) => ({ ...s, label: `P2 · ${s.label}` })),
    ],
  },
  {
    id: 'nabard',
    label: 'NABARD (IT)',
    emoji: '🌾',
    blurb: 'Grade A · IT discipline',
    group: 'Government exams',
    subjects: [
      { label: 'ESI', scope: 'Economic & Social Issues: Indian economy, poverty, inflation, financial inclusion' },
      { label: 'ARD', scope: 'Agriculture & Rural Development essentials: rural credit, schemes, allied activities' },
      { label: 'Aptitude', scope: 'Quantitative aptitude, reasoning and English sections' },
      ...IT_PK,
    ],
  },
  {
    id: 'ibps',
    label: 'IBPS SO (IT)',
    emoji: '🏦',
    blurb: 'IT Officer Scale I · PK focus',
    group: 'Government exams',
    subjects: [
      { label: 'Reasoning', scope: 'Prelims: Reasoning (puzzles, seating arrangement, syllogism, inequalities)' },
      { label: 'English', scope: 'Prelims: English language (RC, cloze, error spotting)' },
      { label: 'Quant', scope: 'Prelims: Quantitative aptitude (DI, arithmetic, series)' },
      ...IT_PK.map((s) => ({ ...s, label: `PK · ${s.label}` })),
    ],
  },
  {
    id: 'it',
    label: 'IT Interviews',
    emoji: '💻',
    blurb: 'Senior SWE · 3 YOE depth',
    group: 'Tech',
    subjects: [
      { label: 'System Design', scope: 'System design: caching, queues, sharding, load balancing, consistency, real interview scenarios' },
      { label: 'DSA', scope: 'Data structures & algorithms at interview level (arrays, trees, graphs, DP basics)' },
      { label: 'JS / TS / Node', scope: 'JavaScript, TypeScript and Node.js internals (event loop, closures, types, streams)' },
      { label: 'React', scope: 'React: rendering model, hooks, performance, state management' },
      { label: 'SQL & NoSQL', scope: 'Databases: SQL query tuning, indexing, transactions, NoSQL modelling trade-offs' },
      { label: 'DevOps & Cloud', scope: 'CI/CD, Docker, AWS fundamentals, observability' },
    ],
  },
  {
    id: 'aws-saa',
    label: 'AWS SAA',
    emoji: '🏗️',
    blurb: 'SAA-C03 scenarios',
    group: 'Tech',
    subjects: [
      { label: 'Secure', scope: 'Domain: Design Secure Architectures (IAM, KMS, network security)' },
      { label: 'Resilient', scope: 'Domain: Design Resilient Architectures (HA, DR, decoupling)' },
      { label: 'Performant', scope: 'Domain: High-Performing Architectures (compute, storage, caching choices)' },
      { label: 'Cost', scope: 'Domain: Cost-Optimized Architectures (pricing models, storage tiers)' },
    ],
  },
  {
    id: 'aws-dva',
    label: 'AWS DVA',
    emoji: '⚙️',
    blurb: 'DVA-C02 scenarios',
    group: 'Tech',
    subjects: [
      { label: 'Development', scope: 'Domain: Development with AWS services (Lambda, DynamoDB, API Gateway, SQS/SNS)' },
      { label: 'Security', scope: 'Domain: Security (Cognito, IAM, KMS, secrets)' },
      { label: 'Deployment', scope: 'Domain: Deployment (SAM, CDK, CodePipeline, blue/green)' },
      { label: 'Troubleshoot', scope: 'Domain: Troubleshooting & Optimization (X-Ray, CloudWatch, performance)' },
    ],
  },
  {
    id: 'aws-sap',
    label: 'AWS SAP',
    emoji: '🧠',
    blurb: 'SAP-C02 professional',
    group: 'Tech',
    subjects: [
      { label: 'Org Complexity', scope: 'Domain: Organizational Complexity (multi-account, Organizations, networking at scale)' },
      { label: 'New Solutions', scope: 'Domain: Design for New Solutions' },
      { label: 'Improvement', scope: 'Domain: Continuous Improvement of existing solutions' },
      { label: 'Migration', scope: 'Domain: Migration & Modernization' },
    ],
  },
];

export const trackById = (id: TrackId): TrackMeta => TRACKS.find((track) => track.id === id)!;
