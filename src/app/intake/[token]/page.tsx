import type { Metadata } from "next";
import { findIntakeLink } from "@/lib/intake";
import IntakeForm from "@/components/IntakeForm";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Send your credit report | Pinder's Prosperity Group",
  robots: { index: false, follow: false },
  referrer: "no-referrer",
};

const MESSAGES = {
  not_found: {
    title: "This link isn't valid",
    body: "Please ask Pinder's Prosperity Group for a new link.",
  },
  expired: {
    title: "This link has expired",
    body: "For your safety, links only work for 7 days. Please ask us for a new one.",
  },
  used: {
    title: "We already have your report",
    body: "Thank you. Your report came through on this link, and we'll be in touch soon.",
  },
} as const;

export default async function IntakePage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const state = await findIntakeLink(token);

  return (
    <main className="min-h-screen bg-[#0b1f3a] px-4 py-8 text-slate-900">
      <div className="mx-auto max-w-md">
        <div className="mb-6 text-center">
          <p className="text-xs font-semibold uppercase tracking-[0.2em] text-[#d4a73a]">
            Pinder&apos;s Prosperity Group
          </p>
          <h1 className="mt-2 text-2xl font-bold text-white">Send us your credit report</h1>
        </div>

        <div className="rounded-2xl bg-white p-5 shadow-xl">
          {state.ok ? (
            <IntakeForm token={token} firstName={state.link.clientFirstName} />
          ) : (
            <div className="py-6 text-center">
              <h2 className="text-lg font-semibold">{MESSAGES[state.reason].title}</h2>
              <p className="mt-2 text-sm text-slate-600">{MESSAGES[state.reason].body}</p>
            </div>
          )}
        </div>

        <p className="mt-6 text-center text-xs leading-relaxed text-slate-300">
          Your report is sent over a secure connection and stored encrypted. Only your
          Pinder&apos;s Prosperity Group advisor can open it, and we remove it from this site
          once it&apos;s safely in your client file.
        </p>
      </div>
    </main>
  );
}
