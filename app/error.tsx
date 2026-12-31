"use client";

import { PosterError } from "@/frontend/components/screens";
import "@/frontend/components/screen-styles";

export default function ErrorPage({ retry }: { error: unknown; retry: () => void }) {
  return <PosterError retry={retry} />;
}
