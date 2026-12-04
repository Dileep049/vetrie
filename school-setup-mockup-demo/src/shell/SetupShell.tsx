import { AnimatePresence, motion } from 'framer-motion'
import type { ReactNode } from 'react'
import { STEPS, useSetup } from '../state/SetupContext'

export function SetupShell({ children }: { children: ReactNode }) {
  const {
    state,
    goBack,
    goNext,
    goTo,
    resetSetup,
    completeSetup,
    canProceed,
    validationMessage,
  } = useSetup()

  const step = state.currentStep
  const isLast = step === STEPS.length - 1
  const progress = ((step + (state.completed ? 1 : 0)) / STEPS.length) * 100

  if (state.completed) {
    return (
      <div className="setup-complete">
        <motion.div
          initial={{ opacity: 0, y: 16, scale: 0.98 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          className="w-full max-w-lg rounded-[var(--radius)] bg-[var(--surface)] p-10 shadow-[var(--shadow)] backdrop-blur"
        >
          <p className="text-sm font-semibold uppercase tracking-[0.14em] text-[var(--teal)]">
            Setup complete
          </p>
          <h1 className="font-display mt-3 text-4xl font-semibold text-[var(--ink)]">
            {state.schoolName} is ready
          </h1>
          <p className="mt-3 text-[var(--ink-soft)]">
            Academic year {state.yearLabel} is configured. This mockup stops here —
            nothing was saved to a real server.
          </p>
          <div className="mt-8 flex flex-wrap gap-3">
            <button
              type="button"
              onClick={resetSetup}
              className="rounded-[var(--radius-sm)] bg-[var(--teal)] px-5 py-2.5 font-medium text-white transition hover:bg-[var(--teal-deep)]"
            >
              Run setup again
            </button>
            <button
              type="button"
              onClick={() => goTo(STEPS.length - 1)}
              className="rounded-[var(--radius-sm)] border border-[var(--line)] bg-white px-5 py-2.5 font-medium text-[var(--ink)]"
            >
              Back to review
            </button>
          </div>
        </motion.div>
      </div>
    )
  }

  return (
    <div className="setup-frame">
      <aside className="setup-aside">
        <div className="setup-aside-header">
          <p className="text-xs font-semibold uppercase tracking-[0.16em] text-teal-200/80">
            First-run setup
          </p>
          <h1 className="font-display mt-2 text-2xl font-semibold leading-tight">
            School configuration
          </h1>
          <p className="mt-2 text-sm text-white/65">
            Guided installer for divisions, campus, curriculum, and slots.
          </p>
        </div>

        <div className="setup-aside-progress">
          <motion.div
            className="h-full rounded-full bg-[var(--accent)]"
            animate={{ width: `${progress}%` }}
            transition={{ type: 'spring', stiffness: 120, damping: 20 }}
          />
        </div>

        <nav className="setup-aside-nav">
          {STEPS.map((s, index) => {
            const done = index < step
            const current = index === step
            return (
              <button
                key={s.id}
                type="button"
                onClick={() => goTo(index)}
                disabled={index > step}
                className={`flex min-w-[7.5rem] items-center gap-3 rounded-[var(--radius-sm)] px-3 py-2.5 text-left transition md:min-w-0 ${
                  current
                    ? 'bg-white/12 text-white'
                    : done
                      ? 'text-white/85 hover:bg-white/8'
                      : 'cursor-not-allowed text-white/35'
                }`}
              >
                <span
                  className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-xs font-semibold ${
                    current
                      ? 'bg-[var(--accent)] text-white'
                      : done
                        ? 'bg-teal-400/30 text-teal-100'
                        : 'bg-white/10 text-white/50'
                  }`}
                >
                  {done ? '✓' : index + 1}
                </span>
                <span className="hidden text-sm font-medium md:inline">{s.label}</span>
                <span className="text-sm font-medium md:hidden">{s.short}</span>
              </button>
            )
          })}
        </nav>

        <button
          type="button"
          onClick={resetSetup}
          className="setup-aside-reset"
        >
          Reset setup
        </button>
      </aside>

      <div className="setup-panel">
        <main className="setup-main setup-scroll">
          <AnimatePresence mode="wait">
            <motion.div
              key={step}
              initial={{ opacity: 0, x: 18 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: -12 }}
              transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
              className="mx-auto w-full max-w-3xl"
            >
              {children}
            </motion.div>
          </AnimatePresence>
        </main>

        <footer className="setup-footer">
          <div className="mx-auto flex h-full max-w-3xl flex-col justify-center gap-3 sm:flex-row sm:items-center sm:justify-between">
            <p className="min-h-5 text-sm text-[var(--danger)]">
              {!canProceed ? validationMessage : '\u00A0'}
            </p>
            <div className="flex shrink-0 items-center justify-end gap-2">
              <button
                type="button"
                onClick={goBack}
                disabled={step === 0}
                className="rounded-[var(--radius-sm)] border border-[var(--line)] bg-white px-4 py-2.5 text-sm font-medium text-[var(--ink)] disabled:cursor-not-allowed disabled:opacity-40"
              >
                Back
              </button>
              {isLast ? (
                <button
                  type="button"
                  onClick={completeSetup}
                  className="rounded-[var(--radius-sm)] bg-[var(--teal)] px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-[var(--teal-deep)]"
                >
                  Complete setup
                </button>
              ) : (
                <button
                  type="button"
                  onClick={goNext}
                  disabled={!canProceed}
                  className="rounded-[var(--radius-sm)] bg-[var(--teal)] px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-[var(--teal-deep)] disabled:cursor-not-allowed disabled:opacity-45"
                >
                  {step === 0 ? 'Begin setup' : 'Next'}
                </button>
              )}
            </div>
          </div>
        </footer>
      </div>
    </div>
  )
}
