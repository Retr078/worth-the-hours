import type { Metadata } from "next";
import { DecideView } from "@/components/views";

// The layout's title template does not apply to the page in the same segment.
export const metadata: Metadata = { title: { absolute: "Decide · Time-Cost" } };

export default function DecidePage() {
  return <DecideView />;
}
