import { Suspense } from "react";
import { CapturesView } from "@/features/captures/captures-view";

export default function Page() {
  // The same browser as All captures, limited to favorites. It reads the URL search params,
  // which needs a Suspense boundary.
  return (
    <Suspense fallback={null}>
      <CapturesView favoritesOnly />
    </Suspense>
  );
}
