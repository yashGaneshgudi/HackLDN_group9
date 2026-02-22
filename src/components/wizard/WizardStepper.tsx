import { cn } from "@/lib/utils";
import { Check } from "lucide-react";

const STEP_LABELS = [
  "Property",
  "Assumptions",
  "Scenarios",
  "Results",
  "Concept Pack",
];

interface Props {
  currentStep: number;
  onStepClick?: (step: number) => void;
  maxReached?: number;
}

export default function WizardStepper({ currentStep, onStepClick, maxReached = 0 }: Props) {
  return (
    <nav className="flex items-center justify-center gap-1 py-6" aria-label="Wizard progress">
      {STEP_LABELS.map((label, i) => {
        const completed = i < currentStep;
        const active = i === currentStep;
        const clickable = onStepClick && i <= Math.max(maxReached, currentStep);

        return (
          <div key={i} className="flex items-center">
            {i > 0 && (
              <div
                className={cn(
                  "mx-1 h-px w-6 sm:w-10 transition-colors",
                  i <= currentStep ? "bg-primary" : "bg-border"
                )}
              />
            )}
            <button
              type="button"
              disabled={!clickable}
              onClick={() => clickable && onStepClick?.(i)}
              className={cn(
                "flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-medium transition-colors",
                active && "bg-primary text-primary-foreground",
                completed && !active && "bg-primary/15 text-primary",
                !active && !completed && "text-muted-foreground",
                clickable && "cursor-pointer hover:opacity-80",
                !clickable && "cursor-default"
              )}
            >
              {completed ? (
                <Check className="h-3.5 w-3.5" />
              ) : (
                <span className="flex h-5 w-5 items-center justify-center rounded-full border text-[10px] font-bold leading-none">
                  {i + 1}
                </span>
              )}
              <span className="hidden sm:inline">{label}</span>
            </button>
          </div>
        );
      })}
    </nav>
  );
}
