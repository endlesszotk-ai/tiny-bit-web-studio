/**
 * State machine behind the Admin confirm sheet (replaces the browser built-in confirm and prompt boxes).
 * No DOM here so it can be unit-tested. A caller awaits `ask()`; the sheet shows the open
 * request and calls `submit` / `cancel`. A required text field is validated here, so the
 * sheet stays open (with the error under the field) until the text is acceptable.
 */

export type ConfirmInput = {
  label: string;
  placeholder?: string;
  initial?: string;
  maxLength?: number;
  /** Must be non-empty after trimming. */
  required?: boolean;
  /** Extra check on the trimmed text; return a message to reject it. */
  validate?: (value: string) => string | null;
  multiline?: boolean;
};

export type ConfirmOptions = {
  title: string;
  /** Plain text; line breaks are kept. Keep amounts and order numbers in here (nothing the old dialog said may be dropped). */
  message: string;
  confirmLabel?: string;
  cancelLabel?: string;
  tone?: "normal" | "danger";
  input?: ConfirmInput;
};

export type ConfirmResult = { confirmed: boolean; value: string };

export type ConfirmRequest = { id: number; options: ConfirmOptions };

export type ConfirmController = {
  ask(options: ConfirmOptions): Promise<ConfirmResult>;
  getRequest(): ConfirmRequest | null;
  subscribe(listener: () => void): () => void;
  /** Returns an error message when the text is rejected (the request stays open), otherwise null. */
  submit(value: string): string | null;
  cancel(): void;
};

export const REQUIRED_MESSAGE = "กรุณากรอกข้อมูลในช่องนี้";

export function checkInput(input: ConfirmInput | undefined, raw: string): string | null {
  if (!input) return null;
  const value = raw.trim();
  if (input.required && value === "") return REQUIRED_MESSAGE;
  if (value !== "" && input.validate) return input.validate(value);
  return null;
}

export function createConfirmController(): ConfirmController {
  let nextId = 1;
  let current: { request: ConfirmRequest; resolve: (r: ConfirmResult) => void } | null = null;
  const listeners = new Set<() => void>();
  const emit = () => listeners.forEach((l) => l());

  return {
    ask(options) {
      // A new question replaces an open one; the old caller gets "not confirmed".
      if (current) {
        const previous = current;
        current = null;
        previous.resolve({ confirmed: false, value: "" });
      }
      return new Promise<ConfirmResult>((resolve) => {
        current = { request: { id: nextId++, options }, resolve };
        emit();
      });
    },
    getRequest: () => current?.request ?? null,
    subscribe(listener) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    submit(value) {
      if (!current) return null;
      const error = checkInput(current.request.options.input, value);
      if (error) return error;
      const done = current;
      current = null;
      done.resolve({ confirmed: true, value: value.trim() });
      emit();
      return null;
    },
    cancel() {
      if (!current) return;
      const done = current;
      current = null;
      done.resolve({ confirmed: false, value: "" });
      emit();
    },
  };
}
