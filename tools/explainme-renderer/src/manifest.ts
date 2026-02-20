import { readFileSync } from "fs";
import type { DirectorJson, DirectorSegment } from "@explainme/shared";

export interface NormalizedManifest {
  manifest: DirectorJson;
  warnings: string[];
}

export function loadAndNormalizeManifest(manifestPath: string): NormalizedManifest {
  const warnings: string[] = [];
  
  let manifest: DirectorJson;
  try {
    const content = readFileSync(manifestPath, "utf-8");
    manifest = JSON.parse(content) as DirectorJson;
  } catch (error) {
    throw new Error(`Failed to load manifest: ${error instanceof Error ? error.message : String(error)}`);
  }

  // Validate basic structure
  if (!manifest.directorVersion || !manifest.segments || !Array.isArray(manifest.segments)) {
    throw new Error("Invalid manifest: missing directorVersion or segments array");
  }

  // Normalize segments
  const normalizedSegments: DirectorSegment[] = manifest.segments.map((segment, index) => {
    const normalized: DirectorSegment = { ...segment };

    // Fix narationText typo
    if ("narationText" in normalized && !normalized.narrationText) {
      normalized.narrationText = (normalized as unknown as { narationText?: string }).narationText || "";
      warnings.push(`Segment ${segment.segmentId || index}: Fixed typo 'narationText' → 'narrationText'`);
      delete (normalized as unknown as { narationText?: string }).narationText;
    }

    // Ensure narrationText exists
    if (!normalized.narrationText || normalized.narrationText.trim() === "") {
      warnings.push(`Segment ${segment.segmentId || index}: Missing narrationText`);
      normalized.narrationText = normalized.narrationText || "";
    }

    // Check for placeholder text
    if (normalized.narrationText.includes("Segment") && normalized.narrationText.includes("narration text")) {
      warnings.push(`Segment ${segment.segmentId || index}: Contains placeholder narration text`);
    }

    // Ensure required fields
    if (!normalized.segmentId) {
      normalized.segmentId = `seg_${index + 1}`;
      warnings.push(`Segment ${index}: Missing segmentId, assigned '${normalized.segmentId}'`);
    }

    if (!normalized.durationSec || normalized.durationSec <= 0) {
      warnings.push(`Segment ${normalized.segmentId}: Invalid durationSec (${normalized.durationSec})`);
    }

    if (!normalized.shot || !normalized.shot.type) {
      warnings.push(`Segment ${normalized.segmentId}: Missing shot.type`);
    }

    // Handle missing imageUrl (will need fallback image)
    if (!normalized.imageUrl) {
      warnings.push(`Segment ${normalized.segmentId}: Missing imageUrl`);
    }

    return normalized;
  });

  return {
    manifest: {
      ...manifest,
      segments: normalizedSegments,
    },
    warnings,
  };
}
