export type NotificationType = 'info' | 'success' | 'warning' | 'error';

export type NotificationCorner = 'top-left' | 'top-right' | 'bottom-left' | 'bottom-right';

export interface AlertOptions {
  title: string;
  text: string;
  /** @default 'Ok' */
  buttonText?: string;
  /** Backdrop click and Esc close it. @default true */
  dismissible?: boolean;
}

export interface ConfirmOptions {
  title: string;
  text: string;
  /** Say what happens ("Delete envelope"); the default is only a fallback. @default 'Confirm' */
  confirmText?: string;
  /** @default 'Cancel' */
  cancelText?: string;
  /** Red confirm button, Cancel focused on open. @default false */
  destructive?: boolean;
  /** Backdrop click and Esc close it, counting as Cancel. @default true */
  dismissible?: boolean;
}

export interface PromptOptions {
  title: string;
  text?: string;
  label?: string;
  placeholder?: string;
  /** @default '' */
  initialValue?: string;
  /** @default 'Confirm' */
  confirmText?: string;
  /** @default 'Cancel' */
  cancelText?: string;
  /** @default false */
  destructive?: boolean;
  /** Backdrop click and Esc close it, counting as Cancel. @default true */
  dismissible?: boolean;
}

/** Options for NotificationService.notifyError. */
export interface NotifyErrorOptions {
  /** Toast (default) or popup. */
  as?: 'toast' | 'popup';
  /** Overrides the type taken from the error's severity. */
  type?: NotificationType;
  /** Overrides the error's text. */
  title?: string;
  /** Popup body; ignored by a toast. */
  text?: string;
}
