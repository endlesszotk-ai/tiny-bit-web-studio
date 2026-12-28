"use client";

import React, { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { createPortal } from "react-dom";

import { createConfirmController, type ConfirmController, type ConfirmOptions } from "@/demos/lineqoa/components/admin/shell/admin-confirm-core";
import { dangerButton, inputClass, primaryButton, secondaryButton } from "@/demos/lineqoa/components/admin/shell/admin-form-ui";
import { trapTab } from "@/demos/lineqoa/components/admin/shell/focus-trap";

/**
 * Replacement for the browser's built-in confirm and prompt boxes in Admin. Call `await confirm({...})` (true / false)
 * or `await prompt({...})` (text, or null when cancelled) and render `dialog` once in the component.
 * The sheet closes before the caller sends anything to the API, so it never stays open while saving.
 */
export function useAdminConfirm() {
  const [controller] = useState<ConfirmController>(() => createConfirmController());
  useEffect(() => () => controller.cancel(), [controller]);
  return {
    confirm: async (options: ConfirmOptions) => (await controller.ask(options)).confirmed,
    /** Resolves with the trimmed text, or null when the person cancelled. */
    prompt: async (options: ConfirmOptions & { input: NonNullable<ConfirmOptions["input"]> }) => {
      const r = await controller.ask(options);
      return r.confirmed ? r.value : null;
    },
    dialog: <AdminConfirmSheet controller={controller} />,
  };
}

function AdminConfirmSheet({ controller }: { controller: ConfirmController }) {
  const request = useSyncExternalStore(controller.subscribe, controller.getRequest, controller.getRequest);
  if (!request) return null;
  return <Panel key={request.id} controller={controller} options={request.options} />;
}

function Panel({ controller, options }: { controller: ConfirmController; options: ConfirmOptions }) {
  const { title, message, confirmLabel = "ยืนยัน", cancelLabel = "ยกเลิก", tone = "normal", input } = options;
  const [value, setValue] = useState(input?.initial ?? "");
  const [error, setError] = useState<string | null>(null);
  const panelRef = useRef<HTMLDivElement>(null);

  function submit() {
    const problem = controller.submit(value);
    if (problem) setError(problem);
  }

  useEffect(() => {
    const opener = document.activeElement as HTMLElement | null;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    (panelRef.current?.querySelector<HTMLElement>("input, textarea") ?? panelRef.current)?.focus();
    // Capture phase + stopPropagation: Esc must close only this sheet, not the sheet underneath it.
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.stopPropagation();
        controller.cancel();
        return;
      }
      trapTab(event, panelRef.current);
    };
    document.addEventListener("keydown", onKey, true);
    return () => {
      document.removeEventListener("keydown", onKey, true);
      document.body.style.overflow = previousOverflow;
      opener?.focus?.();
    };
  }, [controller]);

  const dangerous = tone === "danger";
  const fieldId = "admin-confirm-input";
  const errorId = "admin-confirm-error";
  return createPortal(
    <div className="fixed inset-0 z-[60] flex items-end justify-center sm:items-center">
      <button type="button" aria-label="ปิดหน้าต่าง" tabIndex={-1} onClick={() => controller.cancel()} className="absolute inset-0 bg-black/50 cursor-default" />
      <div
        ref={panelRef}
        role="alertdialog"
        aria-modal="true"
        aria-label={title}
        tabIndex={-1}
        className="relative flex w-full max-w-lg max-h-[92dvh] flex-col animate-sheet-up overflow-y-auto overscroll-contain rounded-t-xl sm:rounded-xl bg-background p-6 pb-[calc(1.25rem+env(safe-area-inset-bottom))] focus:outline-none"
      >
        <h2 className={`break-words font-display text-xl leading-snug ${dangerous ? "text-danger-strong" : ""}`}>{title}</h2>
        <p className="mt-2 whitespace-pre-line break-words text-base tabular-nums">{message}</p>
        {input ? (
          <div className="mt-3">
            <label htmlFor={fieldId} className="mb-2 block text-base">
              {input.label}
            </label>
            {input.multiline ? (
              <textarea
                id={fieldId}
                value={value}
                maxLength={input.maxLength}
                placeholder={input.placeholder}
                aria-invalid={error ? true : undefined}
                aria-describedby={error ? errorId : undefined}
                onChange={(e) => {
                  setValue(e.target.value);
                  setError(null);
                }}
                className={`${inputClass} min-h-[88px] py-2`}
              />
            ) : (
              <input
                id={fieldId}
                value={value}
                maxLength={input.maxLength}
                placeholder={input.placeholder}
                aria-invalid={error ? true : undefined}
                aria-describedby={error ? errorId : undefined}
                onChange={(e) => {
                  setValue(e.target.value);
                  setError(null);
                }}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    submit();
                  }
                }}
                className={inputClass}
              />
            )}
            {error ? (
              <p id={errorId} role="alert" className="mt-1 text-sm text-danger-strong">
                {error}
              </p>
            ) : null}
          </div>
        ) : null}
        <div className="mt-6 grid grid-cols-2 gap-3">
          <button type="button" onClick={() => controller.cancel()} className={secondaryButton}>
            {cancelLabel}
          </button>
          <button type="button" onClick={submit} className={dangerous ? dangerButton : primaryButton}>
            {confirmLabel}
          </button>
        </div>
      </div>
    </div>,
    document.body,
  );
}
