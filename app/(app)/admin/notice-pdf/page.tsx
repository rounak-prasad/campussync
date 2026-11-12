import { Suspense } from "react";
import { FileSpreadsheet } from "lucide-react";

import { DepartmentFormGenerator } from "@/components/DepartmentFormGenerator";

export const dynamic = "force-dynamic";

export default function NoticePdfPage() {
  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <div>
        <h1 className="flex items-center gap-2 text-2xl font-bold tracking-tight">
          <FileSpreadsheet className="h-6 w-6" />
          Department Form &amp; Notice PDF Maker
        </h1>
        <p className="text-sm text-muted-foreground">
          Generate official C.V. Raman Global University Sitting Arrangement
          Sheets, Examination Schedules (FM-EX-02), CSV data files, and
          Letterhead Notice PDFs — or attach them directly to any active notice.
        </p>
      </div>
      <Suspense fallback={null}>
        <DepartmentFormGenerator />
      </Suspense>
    </div>
  );
}
