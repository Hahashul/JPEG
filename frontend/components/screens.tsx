"use client";

// Page not found, error and loading in the poster look. They reuse the Forgot password frame.
import Link from "next/link";
import { Paper } from "./register-poster";
import { Screen } from "./login-poster";

const Go = ({ children }: { children: React.ReactNode }) => (
  <span className="p" style={{ display: "block" }}><span className="fib" data-tear="9" /><span className="t or" data-tear="8">{children}</span></span>
);

/** The same screen for every address that is wrong or private. */
export function PosterNotFound() {
  return (
    <Screen kana="迷子" art="daruma" grips={2} title="Page not found" className="forgot scr not-found">
      <Paper><p>Check the address, or go back to the start.</p></Paper>
      <Link className="go" href="/"><Go>Go to the home page</Go></Link>
    </Screen>
  );
}

export function PosterError({ retry }: { retry: () => void }) {
  return (
    <Screen kana="故障" art="bolt" grips={2} title="This page did not load" className="forgot scr error">
      <Paper><p>Check your internet connection, then try again.</p></Paper>
      <button type="button" className="go" onClick={retry}><Go>Try again</Go></button>
    </Screen>
  );
}

export function PosterLoading() {
  return <Screen kana="準備" art="film" grips={2} title="Loading…" className="forgot scr loading" status still />;
}
