import { EvaluationPlacementHub } from "@/components/EvaluationPlacementHub";

export const dynamic = "force-dynamic";

export default function ResultsPlacementDashboardPage() {
  return (
    <div className="mx-auto max-w-7xl space-y-6 p-4 md:p-6">
      <EvaluationPlacementHub />
    </div>
  );
}
