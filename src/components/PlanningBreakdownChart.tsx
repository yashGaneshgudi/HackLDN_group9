import { useState, useEffect } from "react";
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  ResponsiveContainer,
} from "recharts";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Sparkles } from "lucide-react";
import {
  fetchPlanningBreakdown,
  type PlanningBreakdownResponse,
  type PlanningCategory,
} from "@/services/api";

const BAR_COLORS = {
  approved: "#22c55e",
  notApproved: "#ef4444",
  unknown: "#a1a1aa",
};

interface Props {
  postcode: string | null;
  onDataLoaded?: (data: PlanningBreakdownResponse) => void;
}

function CustomTooltip({ active, payload, label }: any) {
  if (!active || !payload?.length) return null;
  const data = payload[0]?.payload as PlanningCategory | undefined;
  if (!data) return null;

  return (
    <div className="rounded-lg border bg-background p-3 shadow-lg text-sm">
      <p className="font-semibold mb-1.5">{label}</p>
      <div className="space-y-0.5 text-xs">
        <p className="text-green-600">Approved: {data.approved}</p>
        <p className="text-red-500">Rejected: {data.notApproved}</p>
        {data.unknown > 0 && (
          <p className="text-muted-foreground">Pending/Unknown: {data.unknown}</p>
        )}
        <p className="font-medium mt-1 pt-1 border-t">
          Total: {data.total} &middot; {data.approvalRate}% approval
        </p>
      </div>
    </div>
  );
}

const PROGRESS_INTERVAL_MS = 200;
const PROGRESS_STEP = 0.6;
const PROGRESS_CAP = 92;

export default function PlanningBreakdownChart({ postcode, onDataLoaded }: Props) {
  const [data, setData] = useState<PlanningBreakdownResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [progress, setProgress] = useState(0);

  useEffect(() => {
    if (!postcode) return;
    setData(null);
    setError(null);
    setProgress(0);
    setLoading(true);
    let cancelled = false;

    const progressTimer = setInterval(() => {
      setProgress((p) => {
        const next = Math.min(p + PROGRESS_STEP, PROGRESS_CAP);
        return next;
      });
    }, PROGRESS_INTERVAL_MS);

    fetchPlanningBreakdown(postcode)
      .then((result) => {
        if (!cancelled) {
          setData(result);
          onDataLoaded?.(result);
          setProgress(100);
          setTimeout(() => setLoading(false), 400);
        }
      })
      .catch((e: any) => {
        if (!cancelled) {
          setError(e.message || "Failed to load planning breakdown");
          setLoading(false);
        }
      })
      .finally(() => {
        clearInterval(progressTimer);
      });

    return () => {
      cancelled = true;
      clearInterval(progressTimer);
    };
  }, [postcode, onDataLoaded]);

  const handleLoad = async () => {
    if (!postcode) return;
    setProgress(0);
    setLoading(true);
    setError(null);
    const progressTimer = setInterval(() => {
      setProgress((p) => Math.min(p + PROGRESS_STEP, PROGRESS_CAP));
    }, PROGRESS_INTERVAL_MS);
    try {
      const result = await fetchPlanningBreakdown(postcode);
      setData(result);
      onDataLoaded?.(result);
      setProgress(100);
      setTimeout(() => setLoading(false), 400);
    } catch (e: any) {
      setError(e.message || "Failed to load planning breakdown");
      setLoading(false);
    } finally {
      clearInterval(progressTimer);
    }
  };

  if (!postcode) return null;

  if (loading) {
    return (
      <Card>
        <CardContent className="p-4">
          <div className="flex flex-col gap-3 py-4">
            <p className="text-sm font-medium">Analysing planning applications...</p>
            <p className="text-xs text-muted-foreground">
              AI is categorising {postcode} area applications
            </p>
            <div className="w-full rounded-full bg-secondary overflow-hidden h-3">
              <div
                className="h-full rounded-full bg-primary transition-all duration-300 ease-out"
                style={{ width: `${progress}%` }}
              />
            </div>
          </div>
        </CardContent>
      </Card>
    );
  }

  if (error) {
    return (
      <Card>
        <CardContent className="p-4">
          <p className="text-sm text-red-500 mb-2">{error}</p>
          <Button variant="outline" size="sm" onClick={handleLoad}>
            Retry
          </Button>
        </CardContent>
      </Card>
    );
  }

  if (!data || data.totalApplications === 0) {
    return (
      <Card>
        <CardContent className="p-4">
          <p className="text-sm text-muted-foreground">
            {data?.message || "No planning applications found in this area."}
          </p>
        </CardContent>
      </Card>
    );
  }

  const top5ByCount = data.categories
    .filter((c) => c.total > 0)
    .sort((a, b) => b.total - a.total)
    .slice(0, 5);

  const top3ByApproval = data.categories
    .filter((c) => c.total > 0)
    .sort((a, b) => b.approvalRate - a.approvalRate)
    .slice(0, 3);

  return (
    <Card>
      <CardContent className="p-4">
        <h2 className="text-sm font-semibold flex items-center gap-1.5 mb-1">
          <Sparkles className="h-4 w-4 text-primary" />
          Planning Application Breakdown
        </h2>
        <p className="text-[11px] text-muted-foreground mb-4">
          Near {data.postcode} &middot; {data.overallApprovalRate}% overall approval
        </p>

        {top5ByCount.length > 0 && (
          <>
            <p className="text-xs font-semibold text-muted-foreground mb-2">
              Top {top5ByCount.length} Categories by Volume
            </p>
            <div className="w-full" style={{ height: Math.max(300, top5ByCount.length * 32 + 60) }}>
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={top5ByCount}
                  layout="vertical"
                  margin={{ top: 0, right: 20, bottom: 0, left: 0 }}
                >
                  <CartesianGrid strokeDasharray="3 3" horizontal={false} opacity={0.3} />
                  <XAxis type="number" tick={{ fontSize: 11 }} />
                  <YAxis
                    type="category"
                    dataKey="name"
                    width={140}
                    tick={{ fontSize: 11 }}
                  />
                  <Tooltip content={<CustomTooltip />} />
                  <Legend
                    iconSize={10}
                    wrapperStyle={{ fontSize: 11, paddingTop: 8 }}
                  />
                  <Bar
                    dataKey="approved"
                    name="Approved"
                    stackId="stack"
                    fill={BAR_COLORS.approved}
                    radius={[0, 0, 0, 0]}
                  />
                  <Bar
                    dataKey="notApproved"
                    name="Rejected"
                    stackId="stack"
                    fill={BAR_COLORS.notApproved}
                    radius={[0, 0, 0, 0]}
                  />
                  <Bar
                    dataKey="unknown"
                    name="Pending"
                    stackId="stack"
                    fill={BAR_COLORS.unknown}
                    radius={[0, 4, 4, 0]}
                  />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </>
        )}

        {top3ByApproval.length > 0 && (
          <div className="mt-5 pt-4 border-t">
            <p className="text-xs font-semibold text-muted-foreground mb-3">
              Top 3 Highest Approval Rate
            </p>
            <div className="space-y-2">
              {top3ByApproval.map((cat, i) => (
                <div key={cat.name} className="flex items-center gap-3">
                  <span className="text-lg font-bold text-primary w-6 text-center">{i + 1}</span>
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-medium truncate">{cat.name}</p>
                    <div className="flex items-center gap-2 mt-0.5">
                      <div className="flex-1 h-2 rounded-full bg-muted overflow-hidden">
                        <div
                          className="h-full rounded-full bg-green-500"
                          style={{ width: `${cat.approvalRate}%` }}
                        />
                      </div>
                      <span className="text-xs font-semibold text-green-600 w-12 text-right">
                        {cat.approvalRate}%
                      </span>
                    </div>
                  </div>
                  <span className="text-[10px] text-muted-foreground whitespace-nowrap">
                    {cat.approved}/{cat.total}
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}

        <p className="mt-3 text-[10px] text-muted-foreground">
          AI-categorised from Ibex planning data within 500m. Categories are approximate.
        </p>
      </CardContent>
    </Card>
  );
}
