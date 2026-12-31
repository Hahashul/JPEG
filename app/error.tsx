"use client";

import { PosterError } from "@/components/screens";
import "@/components/screen-styles";

export default function ErrorPage({ retry }: { error: unknown; retry: () => void }) {
  return <PosterError retry={retry} />;
}
