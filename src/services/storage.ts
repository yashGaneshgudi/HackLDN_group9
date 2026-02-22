import type { Analysis } from "@/types/analysis";

const STORAGE_KEY = "lotlens_analyses";

export function loadAnalyses(): Analysis[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}

export function saveAnalyses(analyses: Analysis[]): void {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(analyses));
}

export function saveAnalysis(analysis: Analysis): void {
  const all = loadAnalyses();
  const idx = all.findIndex((a) => a.id === analysis.id);
  if (idx >= 0) {
    all[idx] = { ...analysis, updatedAt: new Date().toISOString() };
  } else {
    all.push(analysis);
  }
  saveAnalyses(all);
}

export function deleteAnalysis(id: string): void {
  saveAnalyses(loadAnalyses().filter((a) => a.id !== id));
}

export function duplicateAnalysis(id: string): Analysis | null {
  const all = loadAnalyses();
  const source = all.find((a) => a.id === id);
  if (!source) return null;
  const copy: Analysis = {
    ...JSON.parse(JSON.stringify(source)),
    id: crypto.randomUUID(),
    name: `${source.name} (copy)`,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  };
  all.push(copy);
  saveAnalyses(all);
  return copy;
}

export function exportAnalysis(analysis: Analysis): string {
  return JSON.stringify(analysis, null, 2);
}

export function importAnalysis(json: string): Analysis {
  const data = JSON.parse(json) as Analysis;
  data.id = crypto.randomUUID();
  data.updatedAt = new Date().toISOString();
  saveAnalysis(data);
  return data;
}
