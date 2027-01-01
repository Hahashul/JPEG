"use client";

import { createContext, useContext, useId, useState, type ComponentProps, type ReactNode, type SubmitEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import type { ErrorCode, Result } from "@/backend/types";

export type Errors = Record<string, ReactNode>;
type Help = (code: ErrorCode) => ReactNode;

const ErrorsContext = createContext<Errors>({});

/** Runs an action. A lost connection becomes an ordinary error message. */
export async function attempt<T>(action: () => Promise<Result<T>>): Promise<Result<T>> {
  try {
    return await action();
  } catch {
    return { ok: false, code: "failed", message: "That did not work. Check your internet connection and try again." };
  }
}

const explain = (code: ErrorCode, message: string, help?: Help) => (
  <>{message} {code === "not_logged_in" ? <Link href="/login">Log in</Link> : help?.(code)}</>
);

export const text = (data: FormData, name: string) => String(data.get(name) ?? "").trim();

/** Plain words for what the browser would have said in its own pop-up, one per bad field. */
function emptyOrWrong(form: HTMLFormElement): Errors {
  const found: Errors = {};
  for (const el of form.elements) {
    if (!(el instanceof HTMLInputElement || el instanceof HTMLSelectElement || el instanceof HTMLTextAreaElement) || !el.name || el.validity.valid) continue;
    const v = el.validity;
    found[el.name] = v.valueMissing ? (el instanceof HTMLSelectElement ? "Choose one." : el.type === "file" ? "Choose a file first." : "Fill in this field.")
      : v.typeMismatch && el.type === "email" ? "Write a full email address, like name@example.com."
      : v.tooShort ? `Use at least ${(el as HTMLInputElement).minLength} characters.` : "Check this field.";
  }
  return found;
}

/**
 * One form, one action. Fields keep what was typed, whatever happens.
 * `check` finds mistakes before sending; its keys are field names. `help` adds a link or contact to an error.
 */
export function ActionForm<T>({ ref, ...props }: {
  action: (data: FormData) => Promise<Result<T>>;
  submit: string;
  busy?: string;
  done?: string;
  onDone?: (data: T) => void;
  check?: (data: FormData) => Errors;
  /** Student forms: no browser pop-ups; an empty or wrong field gets the same error block as a server refusal. */
  plain?: boolean;
  confirm?: (data: FormData) => string | null;
  /** Called after a mistake or a refusal has been shown, for forms that must go back to what is saved. */
  onFail?: () => void;
  help?: Help;
  reset?: boolean;
  onInput?: ComponentProps<"form">["onInput"];
  ref?: ComponentProps<"form">["ref"];
  /** The caller draws the button and the general message itself, inside the children. */
  bare?: boolean;
  /** Another button in the same row as the main one. */
  extra?: ReactNode;
  children?: ReactNode | ((state: { busy: boolean; general: ReactNode }) => ReactNode);
}) {
  const router = useRouter();
  const [errors, setErrors] = useState<Errors>({});
  const [general, setGeneral] = useState<ReactNode>(null);
  const [state, setState] = useState<"" | "busy" | "done">("");

  async function onSubmit(e: SubmitEvent<HTMLFormElement>) {
    e.preventDefault();
    if (state === "busy") return;
    const form = e.currentTarget;
    const data = new FormData(form);
    const show = (found: Errors, message: ReactNode = null) => {
      setErrors(found);
      setGeneral(message);
      setState("");
      const first = Object.keys(found)[0];
      const field = first ? form.elements.namedItem(first) : null;
      const target = field instanceof RadioNodeList ? field[0] : field;
      if (target instanceof HTMLElement) target.focus();
    };

    const found = { ...(props.plain ? emptyOrWrong(form) : {}), ...props.check?.(data) };
    if (Object.keys(found).length) { show(found); return props.onFail?.(); }
    const question = props.confirm?.(data);
    if (question && !window.confirm(question)) return;

    show({});
    setState("busy");
    const result = await attempt(() => props.action(data));
    if (!result.ok) {
      const message = explain(result.code, result.message, props.help);
      const known = result.field && form.elements.namedItem(result.field);
      if (known) show({ [result.field!]: message }); else show({}, message);
      return props.onFail?.();
    }
    setState("done");
    if (props.reset) form.reset();
    props.onDone?.(result.data);
    router.refresh();
  }

  return (
    <form ref={ref} className={props.bare ? "bare" : "stack"} onSubmit={onSubmit} onInput={props.onInput} noValidate={!!props.check || props.plain}>
      <ErrorsContext value={errors}>
        {typeof props.children === "function" ? props.children({ busy: state === "busy", general }) : props.children}
      </ErrorsContext>
      {!props.bare && general && <p className="note note-bad" role="alert">{general}</p>}
      {!props.bare && (
        <div className="row">
          <button className="btn" disabled={state === "busy"}>{state === "busy" ? (props.busy ?? "Saving…") : props.submit}</button>
          {props.extra}
          <span role="status">{state === "done" && props.done}</span>
        </div>
      )}
    </form>
  );
}

/** One button, one action. */
export function ActionButton<T>(props: {
  action: () => Promise<Result<T>>;
  children: ReactNode;
  busy?: string;
  done?: string | ((data: T) => string);
  onDone?: (data: T) => void;
  confirm?: string;
  className?: string;
}) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<ReactNode>(null);
  const [failed, setFailed] = useState(false);

  async function onClick() {
    if (props.confirm && !window.confirm(props.confirm)) return;
    setBusy(true);
    setMessage(null);
    const result = await attempt(props.action);
    setBusy(false);
    setFailed(!result.ok);
    if (!result.ok) return setMessage(explain(result.code, result.message));
    setMessage(typeof props.done === "function" ? props.done(result.data) : props.done);
    props.onDone?.(result.data);
    router.refresh();
  }

  return (
    <span className="row">
      <button type="button" className={props.className ?? "btn-plain"} disabled={busy} onClick={onClick}>{busy ? (props.busy ?? "One moment…") : props.children}</button>
      <span role="status" className={failed ? "field-error" : "muted"}>{message}</span>
    </span>
  );
}

export const useErrors = () => useContext(ErrorsContext);

export const useFieldError = (name: string) => useContext(ErrorsContext)[name];

export function FieldError({ name, id }: { name: string; id?: string }) {
  const error = useContext(ErrorsContext)[name];
  return error ? <p className="field-error" id={id} role="alert">{error}</p> : null;
}

/** `wide`: only the admin pages use it, to give a field the whole row. */
type FieldProps = { name: string; label: string; hint?: ReactNode; after?: ReactNode; wide?: boolean };

function useField(name: string, hint: ReactNode) {
  const id = useId();
  const bad = !!useContext(ErrorsContext)[name];
  const described = [hint && `${id}-hint`, bad && `${id}-error`].filter(Boolean).join(" ") || undefined;
  return { id, control: { id, name, className: "input", "aria-invalid": bad, "aria-describedby": described } };
}

function Frame({ id, name, label, hint, after, wide, children }: FieldProps & { id: string; children: ReactNode }) {
  return (
    <div className={wide ? "field w" : "field"}>
      <label htmlFor={id}>{label}</label>
      {hint && <p className="muted" id={`${id}-hint`}>{hint}</p>}
      {children}
      {after}
      <FieldError name={name} id={`${id}-error`} />
    </div>
  );
}

export function Field({ label, hint, after, wide, name, ...input }: FieldProps & ComponentProps<"input">) {
  const { id, control } = useField(name, hint);
  return <Frame {...{ id, name, label, hint, after, wide }}><input {...input} {...control} /></Frame>;
}

export function TextArea({ label, hint, after, wide, name, ...input }: FieldProps & ComponentProps<"textarea">) {
  const { id, control } = useField(name, hint);
  return <Frame {...{ id, name, label, hint, after, wide }}><textarea rows={3} {...input} {...control} /></Frame>;
}

export function Select({ label, hint, after, wide, name, ...input }: FieldProps & ComponentProps<"select">) {
  const { id, control } = useField(name, hint);
  return <Frame {...{ id, name, label, hint, after, wide }}><select {...input} {...control} /></Frame>;
}

/** `quiet`: no error under this tick, because the form shows one error for the whole group. */
export function Tick({ name, children, quiet, ...input }: { name: string; quiet?: boolean } & ComponentProps<"input">) {
  return (
    <div className="field">
      <label className="choice"><input type="checkbox" name={name} {...input} /><span>{children}</span></label>
      {!quiet && <FieldError name={name} />}
    </div>
  );
}

export function PasswordField({ label, hint, autoComplete }: { label: string; hint?: string; autoComplete: string }) {
  const [shown, setShown] = useState(false);
  return (
    <Field name="password" label={label} hint={hint} type={shown ? "text" : "password"} autoComplete={autoComplete} required
      after={<label className="row"><input type="checkbox" checked={shown} onChange={(e) => setShown(e.target.checked)} /> Show password</label>} />
  );
}

/** People never see this field. Only bots fill it in. */
export function Trap() {
  return <div className="trap" aria-hidden="true" style={{ position: "absolute", left: -9999 }}><label>Leave this empty <input name="trap" tabIndex={-1} autoComplete="off" /></label></div>;
}
