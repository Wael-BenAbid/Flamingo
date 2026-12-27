import { AnimatePresence, motion } from "motion/react"
import { AlertTriangle, CheckCircle2, Info, X, XCircle } from "lucide-react"
import { create } from "zustand"

import { useCalm } from "@/lib/appearance"
import { cn } from "@/lib/utils"
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "./alert-dialog"

/* ------------------------------------------------------------------ */
/* Toasts                                                              */
/* ------------------------------------------------------------------ */

export type ToastTone = "success" | "error" | "warning" | "info"

interface ToastItem {
  id: number
  tone: ToastTone
  title: string
  description?: string
}

interface ToastState {
  toasts: ToastItem[]
  push: (tone: ToastTone, title: string, description?: string) => void
  dismiss: (id: number) => void
}

let toastSeq = 0

const useToastStore = create<ToastState>((set, get) => ({
  toasts: [],
  push: (tone, title, description) => {
    const id = ++toastSeq
    set({ toasts: [...get().toasts.slice(-3), { id, tone, title, description }] })
    const ttl = tone === "error" ? 7000 : 4000
    window.setTimeout(() => get().dismiss(id), ttl)
  },
  dismiss: (id) => set({ toasts: get().toasts.filter((t) => t.id !== id) }),
}))

/** Show a short, non-blocking message. Replaces window.alert for feedback. */
export const toast = {
  success: (title: string, description?: string) => useToastStore.getState().push("success", title, description),
  error: (title: string, description?: string) => useToastStore.getState().push("error", title, description),
  warning: (title: string, description?: string) => useToastStore.getState().push("warning", title, description),
  info: (title: string, description?: string) => useToastStore.getState().push("info", title, description),
}

/** The write was refused or did not leave the device. */
export const notSaved = () => toast.error("Rien n'a été enregistré", 'Vérifiez la connexion, puis réessayez.')

const toneStyles: Record<ToastTone, { icon: typeof Info; className: string }> = {
  success: { icon: CheckCircle2, className: "bg-success-soft text-success-ink" },
  error: { icon: XCircle, className: "bg-error-soft text-error-ink" },
  warning: { icon: AlertTriangle, className: "bg-warning-soft text-warning-ink" },
  info: { icon: Info, className: "bg-info-soft text-info-ink" },
}

export function Toaster() {
  const toasts = useToastStore((s) => s.toasts)
  const dismiss = useToastStore((s) => s.dismiss)
  const calm = useCalm()

  return (
    <div
      aria-live="polite"
      aria-atomic="false"
      className="pointer-events-none fixed inset-x-0 bottom-[calc(94px+env(safe-area-inset-bottom))] z-[60] flex flex-col items-center gap-2 px-4 md:bottom-6 md:right-6 md:left-auto md:items-end"
    >
      <AnimatePresence initial={false}>
        {toasts.map((t) => {
          const { icon: Icon, className } = toneStyles[t.tone]
          return (
            <motion.div
              key={t.id}
              layout={!calm}
              initial={calm ? { opacity: 0 } : { opacity: 0, y: 28, scale: 0.92 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={calm ? { opacity: 0 } : { opacity: 0, scale: 0.94, transition: { duration: 0.15 } }}
              transition={{ type: "spring", stiffness: 420, damping: 30 }}
              role={t.tone === "error" ? "alert" : "status"}
              className="pointer-events-auto flex w-full max-w-sm items-start gap-3 rounded-2xl border border-border bg-popover p-3 pr-2 shadow-level-4"
            >
              <span className={cn("grid h-9 w-9 shrink-0 place-items-center rounded-xl", className)} aria-hidden>
                <Icon className="h-5 w-5" />
              </span>
              <div className="min-w-0 flex-1 self-center">
                <p className="text-sm font-semibold text-foreground">{t.title}</p>
                {t.description && <p className="mt-0.5 text-sm text-muted-foreground">{t.description}</p>}
              </div>
              <button
                type="button"
                onClick={() => dismiss(t.id)}
                className="grid h-9 w-9 shrink-0 place-items-center rounded-lg text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground"
                aria-label="Fermer le message"
              >
                <X className="h-4 w-4" />
              </button>
            </motion.div>
          )
        })}
      </AnimatePresence>
    </div>
  )
}

/* ------------------------------------------------------------------ */
/* Confirmation dialog                                                 */
/* ------------------------------------------------------------------ */

export interface ConfirmOptions {
  title: string
  description?: string
  confirmLabel?: string
  cancelLabel?: string
  /** Red confirm button for irreversible actions. */
  destructive?: boolean
}

interface ConfirmState {
  request: (ConfirmOptions & { resolve: (ok: boolean) => void }) | null
  open: (opts: ConfirmOptions) => Promise<boolean>
  settle: (ok: boolean) => void
}

const useConfirmStore = create<ConfirmState>((set, get) => ({
  request: null,
  open: (opts) =>
    new Promise<boolean>((resolve) => {
      get().request?.resolve(false)
      set({ request: { ...opts, resolve } })
    }),
  settle: (ok) => {
    const req = get().request
    if (!req) return
    req.resolve(ok)
    set({ request: null })
  },
}))

/** Promise-based replacement for window.confirm, rendered with the app's dialog. */
export function confirmAction(opts: ConfirmOptions): Promise<boolean> {
  return useConfirmStore.getState().open(opts)
}

export function ConfirmHost() {
  const request = useConfirmStore((s) => s.request)
  const settle = useConfirmStore((s) => s.settle)

  return (
    <AlertDialog open={!!request} onOpenChange={(open) => { if (!open) settle(false) }}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{request?.title}</AlertDialogTitle>
          {request?.description && <AlertDialogDescription>{request.description}</AlertDialogDescription>}
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel onClick={() => settle(false)}>{request?.cancelLabel ?? "Annuler"}</AlertDialogCancel>
          <AlertDialogAction
            variant={request?.destructive ? "destructive" : "primary"}
            onClick={() => settle(true)}
          >
            {request?.confirmLabel ?? "Confirmer"}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  )
}
