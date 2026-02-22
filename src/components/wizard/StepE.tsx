import { useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Badge } from "@/components/ui/badge";
import { FileDown, Layers, Box, AlertTriangle, Eye } from "lucide-react";
import type { Analysis, Scenario, ScenarioResult } from "@/types/analysis";
import { generateFloorPlanSVG } from "@/services/floorPlanGenerator";
import { generatePDF } from "@/services/pdfExport";
import { cn } from "@/lib/utils";

interface Props {
  analysis: Analysis;
  onSelectScenario: (id: string) => void;
  onBack: () => void;
}

const RENDER_VIEWS = [
  { label: "Front Elevation", desc: "Street-facing exterior after renovation" },
  { label: "Rear Elevation", desc: "Garden-facing exterior with extension" },
  { label: "Living Area", desc: "Open-plan living and kitchen interior" },
  { label: "Master Bedroom", desc: "Primary bedroom with en-suite access" },
];

export default function StepE({ analysis, onSelectScenario, onBack }: Props) {
  const enabledScenarios = useMemo(() => analysis.scenarios.filter((s) => s.enabled), [analysis.scenarios]);

  const selectedId = analysis.selectedScenarioId ?? enabledScenarios[0]?.id;
  const selectedScenario = enabledScenarios.find((s) => s.id === selectedId) ?? enabledScenarios[0];
  const selectedResult = analysis.results.find((r) => r.scenarioId === selectedId);

  const floorArea = analysis.property.floorArea ?? 90;
  const svgMarkup = useMemo(
    () => (selectedScenario ? generateFloorPlanSVG(selectedScenario, floorArea) : ""),
    [selectedScenario, floorArea]
  );

  const [activeRender, setActiveRender] = useState(0);

  if (enabledScenarios.length === 0) {
    return (
      <div className="py-20 text-center text-muted-foreground">
        <p>No scenarios available. Go back and generate scenarios first.</p>
        <Button variant="outline" className="mt-4" onClick={onBack}>← Results</Button>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-4xl space-y-8 animate-fade-in">
      <div className="text-center">
        <h2 className="font-display text-2xl font-bold">Concept Pack</h2>
        <p className="mt-1 text-sm text-muted-foreground">
          Floor plan layout and concept renders for your selected scenario
        </p>
      </div>

      {/* Scenario selector */}
      <div className="flex items-center justify-center gap-3">
        <span className="text-sm font-medium">Scenario:</span>
        <Select value={selectedId} onValueChange={onSelectScenario}>
          <SelectTrigger className="w-64">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {enabledScenarios.map((s) => (
              <SelectItem key={s.id} value={s.id}>{s.name}</SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      {/* Floor Plan */}
      <Card>
        <CardHeader>
          <div className="flex items-center gap-2">
            <Layers className="h-5 w-5 text-primary" />
            <CardTitle className="font-display text-xl">Optimised Floor Plan</CardTitle>
          </div>
          <CardDescription>
            {selectedScenario?.name} — {selectedScenario?.unitsCount} {selectedScenario?.unitsCount === 1 ? "unit" : "units"} · {selectedScenario?.layoutNotes}
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div className="flex justify-center rounded-lg border bg-secondary/20 p-6">
            <div dangerouslySetInnerHTML={{ __html: svgMarkup }} />
          </div>
          <p className="mt-2 text-center text-[10px] text-muted-foreground">
            Indicative layout — not to scale. For illustration purposes only.
          </p>
        </CardContent>
      </Card>

      {/* 3D Renders */}
      <Card>
        <CardHeader>
          <div className="flex items-center gap-2">
            <Box className="h-5 w-5 text-primary" />
            <CardTitle className="font-display text-xl">Concept Renders</CardTitle>
          </div>
          <CardDescription>Visualisations of the completed renovation</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          {/* Main render */}
          <div className="relative overflow-hidden rounded-lg border bg-gradient-to-br from-secondary/50 to-muted aspect-video flex items-center justify-center">
            <div className="text-center space-y-2">
              <Eye className="mx-auto h-10 w-10 text-muted-foreground/40" />
              <p className="font-display text-lg font-semibold text-muted-foreground/60">
                {RENDER_VIEWS[activeRender].label}
              </p>
              <p className="text-xs text-muted-foreground/40">
                {RENDER_VIEWS[activeRender].desc}
              </p>
              <Badge variant="outline" className="text-[10px]">
                Placeholder — connect image generation for real renders
              </Badge>
            </div>
          </div>

          {/* Thumbnail strip */}
          <div className="grid grid-cols-4 gap-2">
            {RENDER_VIEWS.map((view, i) => (
              <button
                key={i}
                onClick={() => setActiveRender(i)}
                className={cn(
                  "rounded-lg border bg-gradient-to-br from-secondary/30 to-muted p-3 text-center transition-all",
                  activeRender === i ? "ring-2 ring-primary border-primary" : "hover:border-primary/40"
                )}
              >
                <p className="text-[10px] font-medium truncate">{view.label}</p>
              </button>
            ))}
          </div>
        </CardContent>
      </Card>

      {/* Summary + MAX BID for selected */}
      {selectedResult && (
        <Card className="border-primary/20 bg-primary/5">
          <CardContent className="py-6">
            <div className="grid gap-4 sm:grid-cols-3 text-center">
              <div>
                <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">Net Yield</p>
                <p className="mt-1 font-display text-xl font-bold">{selectedResult.yieldPercent.toFixed(1)}%</p>
              </div>
              <div>
                <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">MAX BID</p>
                <p className="mt-1 font-display text-2xl font-bold text-primary">£{selectedResult.maxBid.toLocaleString()}</p>
                <p className="text-[10px] text-muted-foreground">£{selectedResult.maxBidLow.toLocaleString()} – £{selectedResult.maxBidHigh.toLocaleString()}</p>
              </div>
              <div>
                <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">Monthly Cashflow</p>
                <p className="mt-1 font-display text-xl font-bold">£{selectedResult.monthlyCashflow.toLocaleString()}/mo</p>
              </div>
            </div>
          </CardContent>
        </Card>
      )}

      {/* PDF Export */}
      <div className="flex flex-col items-center gap-3">
        <Button size="lg" className="gap-2" onClick={() => generatePDF(analysis)}>
          <FileDown className="h-4 w-4" />
          Export PDF Report
        </Button>
        <p className="text-[10px] text-muted-foreground">
          Downloads a full Investment Summary with property details, assumptions, scenarios, and MAX BID
        </p>
      </div>

      {/* Disclaimer */}
      <div className="flex items-center justify-center gap-2 text-xs text-muted-foreground">
        <AlertTriangle className="h-3.5 w-3.5" />
        Estimates only — not financial advice
      </div>

      <div className="flex justify-between pt-2">
        <Button variant="outline" size="lg" onClick={onBack}>← Results</Button>
      </div>
    </div>
  );
}
