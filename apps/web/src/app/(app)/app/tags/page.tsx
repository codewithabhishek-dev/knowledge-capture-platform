import { TagsView } from "@/features/tags/tags-view";

// Opt out of instant-navigation validation, as the other app pages do: the shell reads search params.
export const instant = false;

export default function Page() {
  return <TagsView />;
}
