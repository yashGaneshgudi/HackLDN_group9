import { useState, useEffect, useCallback } from "react";
import { useParams, useNavigate } from "react-router-dom";
import { loadAnalyses, saveAnalysis } from "@/services/storage";
import { createBlankAnalysis } from "@/services/analysisHelpers";
import type { Analysis } from "@/types/analysis";
import WizardStepper from "@/components/wizard/WizardStepper";
import StepA from "@/components/wizard/StepA";
import StepB from "@/components/wizard/StepB";
import StepC from "@/components/wizard/StepC";
import StepD from "@/components/wizard/StepD";
import StepE from "@/components/wizard/StepE";

export default function AnalysisWizard() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const [analysis, setAnalysis] = useState<Analysis | null>(null);

  useEffect(() => {
    if (id) {
      const found = loadAnalyses().find((a) => a.id === id);
      if (found) {
        setAnalysis(found);
        return;
      }
    }
    const blank = createBlankAnalysis();
    saveAnalysis(blank);
    navigate(`/analysis/${blank.id}`, { replace: true });
    setAnalysis(blank);
  }, [id]);

  const persist = useCallback((updated: Analysis) => {
    setAnalysis(updated);
    saveAnalysis(updated);
  }, []);

  if (!analysis) return null;

  const goToStep = (step: number) => persist({ ...analysis, currentStep: step });

  return (
    <main className="container max-w-4xl pb-16">
      <WizardStepper
        currentStep={analysis.currentStep}
        onStepClick={goToStep}
        maxReached={analysis.currentStep}
      />

      {analysis.currentStep === 0 && (
        <StepA
          data={analysis.property}
          onChange={(property) => persist({ ...analysis, property, name: property.address || "New Analysis" })}
          onNext={() => goToStep(1)}
        />
      )}

      {analysis.currentStep === 1 && (
        <StepB
          data={analysis.assumptions}
          guidePrice={analysis.property.guidePrice}
          onChange={(assumptions) => persist({ ...analysis, assumptions })}
          onNext={() => goToStep(2)}
          onBack={() => goToStep(0)}
        />
      )}

      {analysis.currentStep === 2 && (
        <StepC
          property={analysis.property}
          assumptions={analysis.assumptions}
          scenarios={analysis.scenarios}
          onChange={(scenarios) => persist({ ...analysis, scenarios })}
          onNext={() => goToStep(3)}
          onBack={() => goToStep(1)}
        />
      )}

      {analysis.currentStep === 3 && (
        <StepD
          property={analysis.property}
          assumptions={analysis.assumptions}
          scenarios={analysis.scenarios}
          results={analysis.results}
          onAssumptionsChange={(assumptions) => persist({ ...analysis, assumptions })}
          onResultsChange={(results) => persist({ ...analysis, results })}
          onNext={() => goToStep(4)}
          onBack={() => goToStep(2)}
        />
      )}

      {analysis.currentStep === 4 && (
        <StepE
          analysis={analysis}
          onSelectScenario={(id) => persist({ ...analysis, selectedScenarioId: id })}
          onBack={() => goToStep(3)}
        />
      )}
    </main>
  );
}
