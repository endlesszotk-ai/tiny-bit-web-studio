"use client";

import React, { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { createPortal } from "react-dom";

import { createConfirmController, type ConfirmController, type ConfirmOptions } from "@/demos/kradok-pos/components/admin/admin-confirm-core";
import { inputClass } from "@/demos/kradok-pos/components/admin/admin-form-ui";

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

const FOCUSABLE = 'button:not([disabled]), input:not([disabled]), textarea:not([disabled]), [href], [tabindex]:not([tabindex="-1"])';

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
      if (event.key === "Tab" && panelRef.current) {
        const items = Array.from(panelRef.current.querySelectorAll<HTMLElement>(FOCUSABLE));
        if (items.length === 0) return;
        const first = items[0];
        const last = items[items.length - 1];
        const active = document.activeElement;
        if (event.shiftKey && (active === first || active === panelRef.current)) {
          event.preventDefault();
          last.focus();
        } else if (!event.shiftKey && active === last) {
          event.preventDefault();
          first.focus();
        }
      }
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
        className="relative flex w-full max-w-lg max-h-[92dvh] flex-col overflow-y-auto overscroll-contain rounded-t-3xl sm:rounded-3xl bg-white p-5 pb-[calc(1.25rem+env(safe-area-inset-bottom))] shadow-xl focus:outline-none"
      >
        <h2 className={`font-display text-lg font-semibold ${dangerous ? "text-danger-strong" : ""}`}>{title}</h2>
        <p className="mt-2 whitespace-pre-line text-base text-body-foreground">{message}</p>
        {input ? (
          <div className="mt-3">
            <label htmlFor={fieldId} className="mb-1 block text-sm font-medium">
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
        <div className="mt-4 grid grid-cols-2 gap-3">
          <button
            type="button"
            onClick={() => controller.cancel()}
            className="min-h-[48px] rounded-xl border border-border-strong bg-white text-sm font-medium cursor-pointer hover:bg-surface-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand"
          >
            {cancelLabel}
          </button>
          <button
            type="button"
            onClick={submit}
            className={`min-h-[48px] rounded-xl text-sm font-semibold text-white cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 ${
              dangerous ? "bg-danger hover:bg-danger-strong focus-visible:ring-danger" : "bg-brand hover:bg-brand-hover focus-visible:ring-brand"
            }`}
          >
            {confirmLabel}
          </button>
        </div>
      </div>
    </div>,
    document.body,
  );
}
