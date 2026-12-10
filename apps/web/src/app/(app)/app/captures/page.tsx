import { Suspense } from "react";
import { CapturesView } from "@/features/captures/captures-view";

export default function Page() {
  // CapturesView reads the URL search params, which needs a Suspense boundary.
  return (
    <Suspense fallback={null}>
      <CapturesView />
    </Suspense>
  );
}
