import { MicrosoftSignInButton } from "@/components/microsoft-sign-in-button";

export function SignInPrompt() {
  return (
    <div className="mx-auto flex min-h-[70vh] max-w-md items-center">
      <div className="flex w-full flex-col items-start rounded-xl border border-[var(--border)] border-t-2 border-t-[var(--accent)] bg-[var(--card)] p-6 sm:p-8">
        <h1 className="page-title">Personal Dashboard</h1>
        <p className="mt-2 text-[var(--muted)]">Sign in with your Microsoft account</p>
        <MicrosoftSignInButton className="mt-8 flex min-h-11 w-full items-center justify-center gap-3 rounded-lg border border-[var(--border-strong)] bg-[var(--card-raised)] px-6 py-3 text-sm font-medium text-white transition-colors hover:border-[var(--accent)] disabled:opacity-50">
          <svg width="20" height="20" viewBox="0 0 21 21" aria-hidden>
            <rect x="1" y="1" width="9" height="9" fill="#f25022" />
            <rect x="11" y="1" width="9" height="9" fill="#7fba00" />
            <rect x="1" y="11" width="9" height="9" fill="#00a4ef" />
            <rect x="11" y="11" width="9" height="9" fill="#ffb900" />
          </svg>
          Sign in with Microsoft
        </MicrosoftSignInButton>
      </div>
    </div>
  );
}
