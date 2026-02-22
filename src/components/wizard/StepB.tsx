import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Slider } from "@/components/ui/slider";
import type { Assumptions, FinancingMode, RenovationLevel, TargetMetric } from "@/types/analysis";
import { calculateStampDuty } from "@/services/analysisHelpers";

interface Props {
  data: Assumptions;
  guidePrice: number;
  onChange: (data: Assumptions) => void;
  onNext: () => void;
  onBack: () => void;
}

const METRICS: { value: TargetMetric; label: string; unit: string }[] = [
  { value: "yield", label: "Net Yield", unit: "%" },
  { value: "roi", label: "Return on Investment", unit: "%" },
  { value: "cashflow", label: "Monthly Cashflow", unit: "£/mo" },
];

const RENO_LEVELS: { value: RenovationLevel; label: string; desc: string }[] = [
  { value: "light", label: "Light", desc: "Cosmetic — paint, carpet, tidy" },
  { value: "medium", label: "Medium", desc: "Kitchen, bathroom, some structural" },
  { value: "full", label: "Full", desc: "Strip-out & full modernisation" },
  { value: "conversion", label: "Conversion", desc: "Layout change, multi-unit split" },
];

export default function StepB({ data, guidePrice, onChange, onNext, onBack }: Props) {
  const set = <K extends keyof Assumptions>(key: K, value: Assumptions[K]) =>
    onChange({ ...data, [key]: value });

  const setMortgage = (key: string, value: number) =>
    onChange({ ...data, mortgage: { ...data.mortgage!, [key]: value } });

  const isMortgage = data.financing === "mortgage";

  const autoStampDuty = () => set("stampDuty", calculateStampDuty(guidePrice));

  return (
    <div className="mx-auto max-w-2xl space-y-6 animate-fade-in">
      {/* Target */}
      <Card>
        <CardHeader>
          <CardTitle className="font-display text-xl">Investment Target</CardTitle>
          <CardDescription>What return are you aiming for?</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label>Target Metric</Label>
              <Select value={data.targetMetric} onValueChange={(v) => set("targetMetric", v as TargetMetric)}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  {METRICS.map((m) => (
                    <SelectItem key={m.value} value={m.value}>{m.label} ({m.unit})</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="targetValue">Target Value ({METRICS.find((m) => m.value === data.targetMetric)?.unit})</Label>
              <Input id="targetValue" type="number" min={0} step={0.5} value={data.targetValue} onChange={(e) => set("targetValue", Number(e.target.value))} />
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Financing */}
      <Card>
        <CardHeader>
          <CardTitle className="font-display text-xl">Financing</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex items-center gap-3">
            <Label htmlFor="fin-toggle">Cash purchase</Label>
            <Switch id="fin-toggle" checked={isMortgage} onCheckedChange={(v) => set("financing", v ? "mortgage" : "cash")} />
            <Label htmlFor="fin-toggle">Mortgage</Label>
          </div>
          {isMortgage && (
            <div className="grid gap-4 sm:grid-cols-3 animate-fade-in">
              <div className="space-y-1.5">
                <Label htmlFor="ltv">LTV (%)</Label>
                <Input id="ltv" type="number" min={0} max={95} value={data.mortgage?.ltv ?? 75} onChange={(e) => setMortgage("ltv", Number(e.target.value))} />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="rate">Interest Rate (%)</Label>
                <Input id="rate" type="number" min={0} max={20} step={0.1} value={data.mortgage?.rate ?? 5.5} onChange={(e) => setMortgage("rate", Number(e.target.value))} />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="term">Term (years)</Label>
                <Input id="term" type="number" min={1} max={40} value={data.mortgage?.term ?? 25} onChange={(e) => setMortgage("term", Number(e.target.value))} />
              </div>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Fees */}
      <Card>
        <CardHeader>
          <CardTitle className="font-display text-xl">Fees</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-3">
            <div className="space-y-1.5">
              <Label htmlFor="stampDuty">Stamp Duty (£)</Label>
              <div className="flex gap-2">
                <Input id="stampDuty" type="number" min={0} value={data.stampDuty} onChange={(e) => set("stampDuty", Number(e.target.value))} />
                <Button type="button" variant="outline" size="sm" className="shrink-0 text-xs" onClick={autoStampDuty}>
                  Auto
                </Button>
              </div>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="auctionFees">Auction Fees (£)</Label>
              <Input id="auctionFees" type="number" min={0} value={data.auctionFees} onChange={(e) => set("auctionFees", Number(e.target.value))} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="legalFees">Legal Fees (£)</Label>
              <Input id="legalFees" type="number" min={0} value={data.legalFees} onChange={(e) => set("legalFees", Number(e.target.value))} />
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Renovation */}
      <Card>
        <CardHeader>
          <CardTitle className="font-display text-xl">Renovation</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="space-y-1.5">
            <Label>Renovation Level</Label>
            <div className="grid gap-2 sm:grid-cols-2">
              {RENO_LEVELS.map((r) => (
                <button
                  key={r.value}
                  type="button"
                  onClick={() => set("renovationLevel", r.value)}
                  className={`rounded-lg border p-3 text-left transition-colors ${
                    data.renovationLevel === r.value
                      ? "border-primary bg-primary/5"
                      : "border-border hover:border-primary/40"
                  }`}
                >
                  <span className="text-sm font-medium">{r.label}</span>
                  <p className="text-xs text-muted-foreground">{r.desc}</p>
                </button>
              ))}
            </div>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="timeline">Timeline (months)</Label>
              <Input id="timeline" type="number" min={1} max={36} value={data.timelineMonths} onChange={(e) => set("timelineMonths", Number(e.target.value))} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="contingency">Contingency (%)</Label>
              <Input id="contingency" type="number" min={0} max={50} value={data.contingencyPercent} onChange={(e) => set("contingencyPercent", Number(e.target.value))} />
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Occupancy & Costs */}
      <Card>
        <CardHeader>
          <CardTitle className="font-display text-xl">Occupancy & Operating Costs</CardTitle>
        </CardHeader>
        <CardContent className="space-y-5">
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <Label>Occupancy</Label>
              <span className="text-sm font-semibold">{data.occupancyPercent}%</span>
            </div>
            <Slider min={50} max={100} step={1} value={[data.occupancyPercent]} onValueChange={([v]) => set("occupancyPercent", v)} />
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="voidWeeks">Void Weeks / Year</Label>
              <Input id="voidWeeks" type="number" min={0} max={26} value={data.voidWeeks} onChange={(e) => set("voidWeeks", Number(e.target.value))} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="opCost">Operating Costs (% of gross)</Label>
              <Input id="opCost" type="number" min={0} max={50} value={data.operatingCostPercent} onChange={(e) => set("operatingCostPercent", Number(e.target.value))} />
            </div>
          </div>
        </CardContent>
      </Card>

      <div className="flex justify-between pt-2">
        <Button variant="outline" size="lg" onClick={onBack}>
          ← Property Details
        </Button>
        <Button size="lg" onClick={onNext}>
          Generate Scenarios →
        </Button>
      </div>
    </div>
  );
}
