import { useState, useEffect, useMemo } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Slider } from "@/components/ui/slider";
import {
  BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Cell,
} from "recharts";
import { Trophy, TrendingUp, PoundSterling, Percent, AlertTriangle, Loader2, ArrowDown, ArrowUp } from "lucide-react";
import type { Scenario, ScenarioResult, Assumptions, PropertyInput } from "@/types/analysis";
import { calculateResults } from "@/services/calculations";
import { cn } from "@/lib/utils";

interface Props {
  property: PropertyInput;
  assumptions: Assumptions;
  scenarios: Scenario[];
  results: ScenarioResult[];
  onAssumptionsChange: (a: Assumptions) => void;
  onResultsChange: (r: ScenarioResult[]) => void;
  onNext: () => void;
  onBack: () => void;
}

const CHART_COLORS = ["hsl(160,60%,28%)", "hsl(28,80%,52%)", "hsl(220,60%,50%)", "hsl(340,65%,47%)", "hsl(45,85%,50%)"];

const fmt = (n: number) => `£${n.toLocaleString()}`;
const fmtPct = (n: number) => `${n.toFixed(1)}%`;

export default function StepD({ property, assumptions, scenarios, results, onAssumptionsChange, onResultsChange, onNext, onBack }: Props) {
  const [loading, setLoading] = useState(false);
  const enabledScenarios = useMemo(() => scenarios.filter((s) => s.enabled), [scenarios]);

  const recalc = async (a: Assumptions = assumptions) => {
    setLoading(true);
    try {
      const r = await calculateResults(scenarios, a, property.guidePrice, property.postcode, property.propertyType);
      onResultsChange(r);
    } finally {
      setLoading(false);
    }
  };

  // Auto-calculate on mount if no results
  useEffect(() => {
    if (results.length === 0 && enabledScenarios.length > 0) {
      recalc();
    }
  }, []);

  const bestResult = useMemo(() => {
    if (results.length === 0) return null;
    return results.reduce((a, b) => (b.compositeScore > a.compositeScore ? b : a), results[0]);
  }, [results]);

  const updateAssumption = <K extends keyof Assumptions>(key: K, value: Assumptions[K]) => {
    const updated = { ...assumptions, [key]: value };
    onAssumptionsChange(updated);
    recalc(updated);
  };

  // Chart data
  const maxBidChartData = results.map((r) => {
    const s = enabledScenarios.find((s) => s.id === r.scenarioId);
    return { name: s?.name ?? "?", maxBid: r.maxBid, maxBidLow: r.maxBidLow, maxBidHigh: r.maxBidHigh };
  });

  const yieldChartData = results.map((r) => {
    const s = enabledScenarios.find((s) => s.id === r.scenarioId);
    return {
      name: s?.name ?? "?",
      yield: r.yieldPercent,
      roi: r.roiPercent,
    };
  });

  const targetLabel = assumptions.targetMetric === "yield" ? "Net Yield" : assumptions.targetMetric === "roi" ? "ROI" : "Cashflow";

  if (enabledScenarios.length === 0) {
    return (
      <div className="py-20 text-center text-muted-foreground">
        <p>No enabled scenarios. Go back and enable at least one.</p>
        <Button variant="outline" className="mt-4" onClick={onBack}>← Scenarios</Button>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-4xl space-y-8 animate-fade-in">
      <div className="text-center">
        <h2 className="font-display text-2xl font-bold">Results Dashboard</h2>
        <p className="mt-1 text-sm text-muted-foreground">
          Financial breakdown and MAX BID for each scenario · Target: {targetLabel} {assumptions.targetMetric === "cashflow" ? fmt(assumptions.targetValue) + "/mo" : fmtPct(assumptions.targetValue)}
        </p>
      </div>

      {loading && (
        <div className="flex justify-center py-6">
          <Loader2 className="h-6 w-6 animate-spin text-primary" />
        </div>
      )}

      {/* Best scenario highlight */}
      {bestResult && !loading && (
        <Card className="border-primary/30 bg-primary/5">
          <CardContent className="flex items-center gap-4 py-5">
            <Trophy className="h-8 w-8 text-primary shrink-0" />
            <div className="flex-1">
              <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">Best Scenario</p>
              <p className="font-display text-lg font-bold">
                {enabledScenarios.find((s) => s.id === bestResult.scenarioId)?.name}
              </p>
            </div>
            <div className="text-right">
              <p className="text-xs text-muted-foreground">MAX BID</p>
              <p className="font-display text-xl font-bold text-primary">{fmt(bestResult.maxBid)}</p>
              <p className="text-[10px] text-muted-foreground">{fmt(bestResult.maxBidLow)} – {fmt(bestResult.maxBidHigh)}</p>
            </div>
            <Badge className="shrink-0">Score {bestResult.compositeScore}</Badge>
          </CardContent>
        </Card>
      )}

      {/* Per-scenario cards */}
      {!loading && results.map((r, i) => {
        const s = enabledScenarios.find((sc) => sc.id === r.scenarioId);
        if (!s) return null;
        const isBest = r.scenarioId === bestResult?.scenarioId;

        return (
          <Card key={r.scenarioId} className={cn(isBest && "ring-1 ring-primary/30")}>
            <CardHeader className="pb-3">
              <div className="flex items-center gap-2">
                <CardTitle className="font-display text-lg">{s.name}</CardTitle>
                {isBest && <Badge variant="default" className="text-[10px]">Best</Badge>}
                <Badge variant="secondary">{s.unitsCount} {s.unitsCount === 1 ? "unit" : "units"}</Badge>
              </div>
              <CardDescription>{s.description}</CardDescription>
            </CardHeader>
            <CardContent>
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                <MetricBox icon={PoundSterling} label="Gross Rent" value={fmt(r.grossAnnualRent)} sub={`up to ${fmt(r.grossAnnualRentHigh)}`} />
                <MetricBox icon={TrendingUp} label="Occ. Adj. Rent" value={fmt(r.occupancyAdjustedRent)} sub={`${assumptions.occupancyPercent}% occupancy`} />
                <MetricBox icon={ArrowDown} label="Operating Costs" value={fmt(r.operatingCosts)} sub={`${assumptions.operatingCostPercent}% of gross`} />
                <MetricBox icon={ArrowUp} label="NOI" value={fmt(r.noi)} highlight />
              </div>
              <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-4">
                <MetricBox icon={Percent} label="Net Yield" value={fmtPct(r.yieldPercent)} highlight={assumptions.targetMetric === "yield"} />
                <MetricBox icon={Percent} label="ROI" value={fmtPct(r.roiPercent)} highlight={assumptions.targetMetric === "roi"} />
                <MetricBox icon={PoundSterling} label="Monthly Cashflow" value={fmt(r.monthlyCashflow)} highlight={assumptions.targetMetric === "cashflow"} />
                <MetricBox icon={PoundSterling} label="Total Project Cost" value={fmt(r.totalProjectCost)} />
              </div>
              <div className="mt-4 rounded-lg border bg-secondary/30 p-4 text-center">
                <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">MAX BID to hit {targetLabel} target</p>
                <p className="mt-1 font-display text-2xl font-bold text-primary">{fmt(r.maxBid)}</p>
                <p className="text-xs text-muted-foreground">
                  Sensitivity: {fmt(r.maxBidLow)} – {fmt(r.maxBidHigh)}
                </p>
              </div>
            </CardContent>
          </Card>
        );
      })}

      {/* Charts */}
      {!loading && results.length > 0 && (
        <div className="grid gap-6 md:grid-cols-2">
          {/* MAX BID comparison */}
          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="font-display text-base">MAX BID Comparison</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="h-64">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={maxBidChartData} margin={{ top: 5, right: 5, bottom: 5, left: 5 }}>
                    <CartesianGrid strokeDasharray="3 3" className="stroke-border" />
                    <XAxis dataKey="name" tick={{ fontSize: 11 }} />
                    <YAxis tickFormatter={(v) => `£${(v / 1000).toFixed(0)}k`} tick={{ fontSize: 11 }} />
                    <Tooltip formatter={(v: number) => fmt(v)} />
                    <Bar dataKey="maxBid" radius={[4, 4, 0, 0]}>
                      {maxBidChartData.map((_, i) => (
                        <Cell key={i} fill={CHART_COLORS[i % CHART_COLORS.length]} />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </CardContent>
          </Card>

          {/* Yield / ROI comparison */}
          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="font-display text-base">Yield & ROI Comparison</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="h-64">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={yieldChartData} margin={{ top: 5, right: 5, bottom: 5, left: 5 }}>
                    <CartesianGrid strokeDasharray="3 3" className="stroke-border" />
                    <XAxis dataKey="name" tick={{ fontSize: 11 }} />
                    <YAxis tickFormatter={(v) => `${v}%`} tick={{ fontSize: 11 }} />
                    <Tooltip formatter={(v: number) => `${v.toFixed(1)}%`} />
                    <Bar dataKey="yield" name="Net Yield" fill="hsl(160,60%,28%)" radius={[4, 4, 0, 0]} />
                    <Bar dataKey="roi" name="ROI" fill="hsl(28,80%,52%)" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </CardContent>
          </Card>
        </div>
      )}

      {/* Live assumption editing */}
      {!loading && results.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle className="font-display text-base">Adjust Assumptions Live</CardTitle>
            <CardDescription>Change values to instantly recalculate all results</CardDescription>
          </CardHeader>
          <CardContent>
            <div className="grid gap-4 sm:grid-cols-3">
              <div className="space-y-1.5">
                <Label>Target Value ({assumptions.targetMetric === "cashflow" ? "£/mo" : "%"})</Label>
                <Input type="number" min={0} step={0.5} value={assumptions.targetValue} onChange={(e) => updateAssumption("targetValue", Number(e.target.value))} />
              </div>
              <div className="space-y-3">
                <div className="flex justify-between">
                  <Label>Occupancy</Label>
                  <span className="text-sm font-semibold">{assumptions.occupancyPercent}%</span>
                </div>
                <Slider min={50} max={100} step={1} value={[assumptions.occupancyPercent]} onValueChange={([v]) => updateAssumption("occupancyPercent", v)} />
              </div>
              <div className="space-y-1.5">
                <Label>Operating Costs (%)</Label>
                <Input type="number" min={0} max={50} value={assumptions.operatingCostPercent} onChange={(e) => updateAssumption("operatingCostPercent", Number(e.target.value))} />
              </div>
            </div>
          </CardContent>
        </Card>
      )}

      {/* Disclaimer */}
      <div className="flex items-center justify-center gap-2 text-xs text-muted-foreground">
        <AlertTriangle className="h-3.5 w-3.5" />
        Estimates only — not financial advice
      </div>

      <div className="flex justify-between pt-2">
        <Button variant="outline" size="lg" onClick={onBack}>← Scenarios</Button>
        <Button size="lg" onClick={onNext}>Concept Pack →</Button>
      </div>
    </div>
  );
}

function MetricBox({ icon: Icon, label, value, sub, highlight }: { icon: React.ElementType; label: string; value: string; sub?: string; highlight?: boolean }) {
  return (
    <div className={cn("rounded-lg border p-3", highlight && "border-primary/30 bg-primary/5")}>
      <div className="flex items-center gap-1 text-[10px] font-medium uppercase tracking-wide text-muted-foreground">
        <Icon className="h-3 w-3" />
        {label}
      </div>
      <p className={cn("mt-1 text-sm font-semibold", highlight && "text-primary")}>{value}</p>
      {sub && <p className="text-[10px] text-muted-foreground">{sub}</p>}
    </div>
  );
}
