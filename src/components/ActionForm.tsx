"use client";
import { createContext, startTransition, useActionState, useContext, useEffect, useRef, type ReactNode } from "react";
import type { ActionState } from "@/app/actions/result";

type Action = (state: ActionState, fd: FormData) => Promise<ActionState>;

const PendingContext = createContext(false);

/**
 * サーバーアクション用フォーム。結果メッセージを下に表示する。
 * React 19 の <form action> は送信後に入力を自動リセットするため、
 * onSubmit から startTransition で呼び出し、エラー時に入力内容が消えないようにしている。
 */
export function ActionForm({
  action,
  children,
  className,
  confirm,
  resetOnSuccess,
}: {
  action: Action;
  children: ReactNode;
  className?: string;
  /** 送信前の確認ダイアログ（関数なら送信時に文言を決める。null を返すと送信しない） */
  confirm?: string | (() => string | null);
  resetOnSuccess?: boolean;
}) {
  const [state, formAction, pending] = useActionState(action, null);
  const ref = useRef<HTMLFormElement>(null);
  useEffect(() => {
    if (state?.ok && resetOnSuccess) ref.current?.reset();
  }, [state, resetOnSuccess]);
  return (
    <PendingContext.Provider value={pending}>
      <form
        ref={ref}
        className={className}
        onSubmit={(e) => {
          e.preventDefault();
          if (pending) return;
          if (confirm) {
            const msg = typeof confirm === "function" ? confirm() : confirm;
            if (!msg || !window.confirm(msg)) return;
          }
          const fd = new FormData(e.currentTarget, (e.nativeEvent as SubmitEvent).submitter);
          startTransition(() => formAction(fd));
        }}
      >
        {children}
        <FormMessage state={state} />
      </form>
    </PendingContext.Provider>
  );
}

export function FormMessage({ state }: { state: ActionState }) {
  if (!state) return null;
  if (state.error)
    return <p className="mt-2 rounded-lg bg-red-50 px-3 py-2 text-sm font-bold text-red-700">{state.error}</p>;
  if (state.ok)
    return <p className="mt-2 rounded-lg bg-green-50 px-3 py-2 text-sm font-bold text-green-700">{state.ok}</p>;
  return null;
}

export function SubmitButton({
  children,
  className = "btn-primary",
  name,
  value,
  disabled,
}: {
  children: ReactNode;
  className?: string;
  name?: string;
  value?: string;
  disabled?: boolean;
}) {
  const pending = useContext(PendingContext);
  return (
    <button type="submit" className={className} name={name} value={value} disabled={pending || disabled}>
      {pending ? "処理中…" : children}
    </button>
  );
}
