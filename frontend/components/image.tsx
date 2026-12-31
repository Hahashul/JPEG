"use client";

import { useState } from "react";
import type { ImageLink, Result } from "@/backend/types";
import { attempt, Field } from "./form";
import { Img } from "./ui";

export const pickedImage = (data: FormData) => data.get("image") as File;
export const checkImage = (data: FormData) => (pickedImage(data).size ? {} : { image: "Choose an image first." });

export function ImageField({ label, hint }: { label: string; hint?: string }) {
  const [preview, setPreview] = useState("");
  return (
    <Field name="image" label={label} hint={hint} type="file" accept="image/*" required
      onChange={(e) => {
        if (preview) URL.revokeObjectURL(preview);
        const file = e.target.files?.[0];
        setPreview(file ? URL.createObjectURL(file) : "");
      }}
      after={preview && <Img src={preview} alt="The image you chose" onError={() => setPreview("")} />} />
  );
}

/** Private images load only when somebody asks for them. */
export function PrivateImage({ load, label }: { load: () => Promise<Result<ImageLink>>; label: string }) {
  const [state, setState] = useState<{ busy?: boolean; url?: string; error?: string }>({});
  async function open() {
    if (state.url) return setState({});
    setState({ busy: true });
    const result = await attempt(load);
    setState(result.ok ? { url: result.data.url } : { error: result.message });
  }
  return (
    <div className="stack-tight justify-items-start">
      <button type="button" className="btn-plain" disabled={state.busy} onClick={open}>{state.busy ? "Loading…" : state.url ? "Hide" : label}</button>
      {state.error && <p className="field-error" role="alert">{state.error}</p>}
      {state.url && <Img src={state.url} alt={label} onError={() => setState({ error: "The image did not load. Try again." })} />}
    </div>
  );
}
