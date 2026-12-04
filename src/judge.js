import { DETECTOR_DEFINITIONS, analyzeMessage, drillById } from './scamshield-core.js';

export const JUDGE_TOTAL_MS = 30000;
export const JUDGE_PHASE_MS = 10000;
export const JUDGE_SAMPLE_IDS = Object.freeze(['bank-account-lock', 'school-pickup-change']);

function metric(label, value) {
  return { label, value };
}

function summarizeSample(id) {
  const drill = drillById(id);
  if (!drill) throw new Error(`Unknown judge demo sample: ${id}`);
  const analysis = analyzeMessage(drill.input);
  const detected = analysis.tactics.filter((item) => item.status === 'detected');
  const spanCount = detected.reduce((total, item) => total + item.matchedSpans.length, 0);
  const topTactic = detected.slice().sort((a, b) => b.contribution - a.contribution)[0] || null;
  return {
    id,
    title: drill.title,
    analysis,
    score: analysis.verdict.score,
    maxScore: analysis.verdict.maxScore,
    label: analysis.verdict.label,
    detected,
    detectedCount: detected.length,
    spanCount,
    topTactic,
    unevaluatedCount: analysis.unevaluated.length,
  };
}

export function buildJudgeScript() {
  const [scam, notice] = JUDGE_SAMPLE_IDS.map(summarizeSample);
  const detectorCount = DETECTOR_DEFINITIONS.length;
  const scoreDelta = scam.score - notice.score;
  const spanDelta = scam.spanCount - notice.spanCount;
  const topName = scam.topTactic ? scam.topTactic.name : 'no tactic';

  const phases = [
    {
      kind: 'pressure',
      label: 'Pressure scan',
      verdict: `${scam.title} scores ${scam.score} of ${scam.maxScore}`,
      detail: `${scam.detectedCount} of ${detectorCount} tactic detectors matched ${scam.spanCount} exact evidence spans. The strongest signal is ${topName}.`,
      metrics: [
        metric('Pressure score', `${scam.score} of ${scam.maxScore}`),
        metric('Detectors matched', `${scam.detectedCount} of ${detectorCount}`),
        metric('Evidence spans', String(scam.spanCount)),
      ],
    },
    {
      kind: 'ordinary',
      label: 'Ordinary notice',
      verdict: `${notice.title} scores ${notice.score} of ${notice.maxScore}`,
      detail: `No detector matched, yet the verdict still says unverified because ${notice.unevaluatedCount} real-world checks stay outside the page.`,
      metrics: [
        metric('Pressure score', `${notice.score} of ${notice.maxScore}`),
        metric('Detectors matched', `${notice.detectedCount} of ${detectorCount}`),
        metric('Unchecked checks', String(notice.unevaluatedCount)),
      ],
    },
    {
      kind: 'comparison',
      label: 'Measured comparison',
      verdict: `The pressure score differs by ${scoreDelta} points`,
      detail: `The same engine measured ${spanDelta} more exact evidence spans in the pressured message. Both messages remain unverified until a trusted route confirms them.`,
      metrics: [
        metric('Score delta', `${scoreDelta} points`),
        metric('Span delta', String(spanDelta)),
        metric('Unchecked checks', String(scam.unevaluatedCount)),
      ],
    },
  ];

  return {
    totalMs: JUDGE_TOTAL_MS,
    phaseMs: JUDGE_PHASE_MS,
    detectorCount,
    scam,
    notice,
    phases,
    resting: {
      verdict: `${scam.score} of ${scam.maxScore} against ${notice.score} of ${notice.maxScore}, both unverified`,
      detail: `The demo compares one pressured synthetic scam with one ordinary synthetic notice through the same ${detectorCount} detector engine used below.`,
      metrics: [
        metric('Detectors in engine', String(detectorCount)),
        metric('Comparison messages', String(JUDGE_SAMPLE_IDS.length)),
        metric('Engine source', 'Same analyzer'),
      ],
    },
    closing: {
      verdict: `${scam.detectedCount} detectors separated the pressured message from the ordinary notice`,
      detail: `The measured score moved from ${scam.score} of ${scam.maxScore} to ${notice.score} of ${notice.maxScore}. A zero score is not approval, so the proof ends with verification still required.`,
      metrics: [
        metric('Score delta', `${scoreDelta} points`),
        metric('Evidence span delta', String(spanDelta)),
        metric('Unchecked checks per message', String(scam.unevaluatedCount)),
      ],
    },
  };
}
