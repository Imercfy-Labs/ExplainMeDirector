import type { DirectorJson, DirectorSegment, ValidationIssue } from '../types/explainme';

export function computeTotalDurationSec(d: DirectorJson): number {
  if (!d.segments?.length) return 0;
  return d.segments.reduce((sum, s) => sum + (s.durationSec ?? 0), 0);
}

export function validateTotalDuration(d: DirectorJson): ValidationIssue[] {
  const issues: ValidationIssue[] = [];
  const total = computeTotalDurationSec(d);
  const target = d.targetDurationSec ?? 0;
  if (target <= 0) return issues;
  const ratio = total / target;
  if (ratio < 0.8) {
    issues.push({ message: `Total duration ${total.toFixed(1)}s is more than 20% below target ${target}s`, severity: 'warning' });
  } else if (ratio > 1.2) {
    issues.push({ message: `Total duration ${total.toFixed(1)}s is more than 20% above target ${target}s`, severity: 'warning' });
  }
  return issues;
}

export function validateSegmentTimeline(d: DirectorJson): ValidationIssue[] {
  const issues: ValidationIssue[] = [];
  const segs = d.segments ?? [];
  for (let i = 0; i < segs.length; i++) {
    const s = segs[i];
    const start = s.startHintSec ?? 0;
    const dur = s.durationSec ?? 0;
    const end = start + dur;
    if (i > 0) {
      const prev = segs[i - 1];
      const prevEnd = (prev.startHintSec ?? 0) + (prev.durationSec ?? 0);
      if (start < prevEnd - 0.01) {
        issues.push({ segmentId: s.segmentId, path: 'startHintSec', message: 'Segment start overlaps or is not monotonic', severity: 'error' });
      }
    }
    for (let j = i + 1; j < segs.length; j++) {
      const other = segs[j];
      const otherStart = other.startHintSec ?? 0;
      if (otherStart < end - 0.01) {
        issues.push({ segmentId: s.segmentId, message: 'Segment overlap detected', severity: 'error' });
        break;
      }
    }
  }
  return issues;
}

export function validateOverlayBounds(d: DirectorJson): ValidationIssue[] {
  const issues: ValidationIssue[] = [];
  for (const seg of d.segments ?? []) {
    const segStartMs = (seg.startHintSec ?? 0) * 1000;
    const segEndMs = segStartMs + (seg.durationSec ?? 0) * 1000;
    for (const ov of seg.overlays ?? []) {
      const start = ov.startMs ?? 0;
      const end = ov.endMs ?? start;
      if (start < 0 || start > 12000) {
        issues.push({ segmentId: seg.segmentId, message: `Overlay startMs ${start} out of bounds [0, 12000]`, severity: 'warning' });
      }
      if (end < 0 || end > 12000) {
        issues.push({ segmentId: seg.segmentId, message: `Overlay endMs ${end} out of bounds [0, 12000]`, severity: 'warning' });
      }
      if (start < segStartMs || end > segEndMs) {
        issues.push({ segmentId: seg.segmentId, message: 'Overlay outside segment duration', severity: 'warning' });
      }
    }
  }
  return issues;
}

export function validateShotDiversity(d: DirectorJson): ValidationIssue[] {
  const issues: ValidationIssue[] = [];
  const segs = d.segments ?? [];
  const types = segs.map((s) => s.shot?.type).filter(Boolean);
  let consecutiveSame = 1;
  let maxConsecutive = 1;
  for (let i = 1; i < types.length; i++) {
    if (types[i] === types[i - 1]) {
      consecutiveSame++;
      maxConsecutive = Math.max(maxConsecutive, consecutiveSame);
    } else {
      consecutiveSame = 1;
    }
  }
  if (maxConsecutive > 3) {
    issues.push({ message: 'Too many consecutive segments with same shot type (max 3 recommended)', severity: 'warning' });
  }
  return issues;
}

const REQUIRED_ROLES: DirectorSegment['role'][] = ['HOOK', 'RECAP'];

export function validateRequiredRoles(d: DirectorJson): ValidationIssue[] {
  const issues: ValidationIssue[] = [];
  const roles = new Set((d.segments ?? []).map((s) => s.role));
  for (const r of REQUIRED_ROLES) {
    if (!roles.has(r)) {
      issues.push({ message: `Missing required role: ${r}`, severity: 'error' });
    }
  }
  return issues;
}

export function validateDirectorQuality(d: DirectorJson): ValidationIssue[] {
  return [
    ...validateTotalDuration(d),
    ...validateSegmentTimeline(d),
    ...validateOverlayBounds(d),
    ...validateShotDiversity(d),
    ...validateRequiredRoles(d),
  ];
}

export function formatIssuesForLlm(issues: ValidationIssue[]): string {
  return issues.map((i) => `[${i.severity ?? 'warning'}] ${i.segmentId ?? 'global'}: ${i.message}`).join('\n');
}
