import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Switch } from "@/components/ui/switch";
import { Loader2, Sparkles, Clock, PoundSterling, CheckCircle2, XCircle, Building2 } from "lucide-react";
import type { Scenario, PropertyInput, Assumptions } from "@/types/analysis";
import { generateScenarios } from "@/services/scenarioEngine";
import { cn } from "@/lib/utils";

interface Props {
  property: PropertyInput;
  assumptions: Assumptions;
  scenarios: Scenario[];
  onChange: (scenarios: Scenario[]) => void;
  onNext: () => void;
  onBack: () => void;
}

export default function StepC({ property, assumptions, scenarios, onChange, onNext, onBack }: Props) {
  const [loading, setLoading] = useState(false);

  const handleGenerate = async () => {
    setLoading(true);
    try {
      const result = await generateScenarios(property, assumptions);
      onChange(result);
    } finally {
      setLoading(false);
    }
  };

  const toggleScenario = (id: string) => {
    onChange(scenarios.map((s) => (s.id === id ? { ...s, enabled: !s.enabled } : s)));
  };

  const enabledCount = scenarios.filter((s) => s.enabled).length;

  const likelihoodColor = (score: number) => {
    if (score >= 75) return "text-success";
    if (score >= 45) return "text-warning";
    return "text-destructive";
  };

  const likelihoodBg = (score: number) => {
    if (score >= 75) return "bg-success/10";
    if (score >= 45) return "bg-warning/10";
    return "bg-destructive/10";
  };

  return (
    <div className="mx-auto max-w-3xl space-y-6 animate-fade-in">
      <div className="text-center">
        <h2 className="font-display text-2xl font-bold">Renovation Scenarios</h2>
        <p className="mt-1 text-sm text-muted-foreground">
          Generate scenarios based on property attributes, local rents, and planning data
        </p>
      </div>

      {/* Generate button */}
      <div className="flex justify-center">
        <Button size="lg" onClick={handleGenerate} disabled={loading} className="gap-2">
          {loading ? (
            <Loader2 className="h-4 w-4 animate-spin" />
          ) : (
            <Sparkles className="h-4 w-4" />
          )}
          {scenarios.length > 0 ? "Regenerate Scenarios" : "Generate Scenarios"}
        </Button>
      </div>

      {/* Scenario cards */}
      {scenarios.length > 0 && (
        <div className="space-y-4">
          {scenarios.map((s, i) => (
            <Card
              key={s.id}
              className={cn(
                "transition-all",
                !s.enabled && "opacity-50"
              )}
              style={{ animationDelay: `${i * 80}ms` }}
            >
              <CardHeader className="flex flex-row items-start justify-between gap-4 space-y-0 pb-3">
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2">
                    <Building2 className="h-4 w-4 text-primary shrink-0" />
                    <CardTitle className="font-display text-lg">{s.name}</CardTitle>
                    <Badge variant="secondary" className="shrink-0">
                      {s.unitsCount} {s.unitsCount === 1 ? "unit" : "units"}
                    </Badge>
                  </div>
                  <p className="mt-1 text-sm text-muted-foreground">{s.description}</p>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <span className="text-xs text-muted-foreground">{s.enabled ? "On" : "Off"}</span>
                  <Switch checked={s.enabled} onCheckedChange={() => toggleScenario(s.id)} />
                </div>
              </CardHeader>
              <CardContent className="space-y-4">
                {/* Key metrics row */}
                <div className="grid grid-cols-3 gap-3">
                  <div className="rounded-lg border p-3">
                    <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
                      <PoundSterling className="h-3.5 w-3.5" />
                      Renovation Cost
                    </div>
                    <p className="mt-1 text-sm font-semibold">
                      £{s.renovationCostLow.toLocaleString()} – £{s.renovationCostHigh.toLocaleString()}
                    </p>
                  </div>
                  <div className="rounded-lg border p-3">
                    <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
                      <Clock className="h-3.5 w-3.5" />
                      Timeline
                    </div>
                    <p className="mt-1 text-sm font-semibold">{s.timelineMonths} months</p>
                  </div>
                  <div className={cn("rounded-lg p-3", likelihoodBg(s.likelihoodScore))}>
                    <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
                      {s.likelihoodScore >= 60 ? (
                        <CheckCircle2 className="h-3.5 w-3.5" />
                      ) : (
                        <XCircle className="h-3.5 w-3.5" />
                      )}
                      Likelihood
                    </div>
                    <p className={cn("mt-1 text-sm font-bold", likelihoodColor(s.likelihoodScore))}>
                      {s.likelihoodScore}/100
                    </p>
                  </div>
                </div>

                {/* Works summary */}
                <div>
                  <p className="text-xs font-medium text-muted-foreground uppercase tracking-wide mb-1">Works</p>
                  <p className="text-sm">{s.worksSummary}</p>
                </div>

                {/* Layout notes */}
                <div>
                  <p className="text-xs font-medium text-muted-foreground uppercase tracking-wide mb-1">Layout</p>
                  <p className="text-sm">{s.layoutNotes}</p>
                </div>

                {/* Likelihood reasons */}
                <div>
                  <p className="text-xs font-medium text-muted-foreground uppercase tracking-wide mb-1">Approval Factors</p>
                  <ul className="space-y-1">
                    {s.likelihoodReasons.map((r, j) => (
                      <li key={j} className="flex items-start gap-1.5 text-sm text-muted-foreground">
                        <span className="mt-1.5 h-1 w-1 shrink-0 rounded-full bg-muted-foreground" />
                        {r}
                      </li>
                    ))}
                  </ul>
                </div>
              </CardContent>
            </Card>
          ))}

          <p className="text-center text-xs text-muted-foreground">
            {enabledCount} of {scenarios.length} scenarios enabled for results
          </p>
        </div>
      )}

      <div className="flex justify-between pt-2">
        <Button variant="outline" size="lg" onClick={onBack}>
          ← Assumptions
        </Button>
        <Button size="lg" disabled={enabledCount === 0} onClick={onNext}>
          View Results →
        </Button>
      </div>
    </div>
  );
}
