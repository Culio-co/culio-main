"use client";

import Image from "next/image";
import Link from "next/link";
import { useState } from "react";
import { FcGoogle } from "react-icons/fc";
import { IconLock } from "@tabler/icons-react";
import { Spinner } from "@/components/ui/spinner";
import { authClient } from "@/lib/auth-client";

export function AdminLogin({
  signedIn,
  initialNotice,
}: {
  signedIn: boolean;
  initialNotice: string;
}) {
  const [pending, setPending] = useState(false);
  const [notice, setNotice] = useState(initialNotice);
  const buttonLabel = signedIn ? "Use another Google account" : "Continue with Google";

  async function signIn() {
    if (pending) return;
    setPending(true);
    setNotice("");
    try {
      if (signedIn) {
        const result = await authClient.signOut();
        if (result.error) throw new Error("Sign out failed");
      }
      const result = await authClient.signIn.social({
        provider: "google",
        callbackURL: "/admin",
        errorCallbackURL: "/admin/login?error=google",
      });
      if (result.error) {
        setNotice("We couldn't start Google sign-in. Please try again.");
        setPending(false);
      }
    } catch {
      setNotice("We couldn't connect. Check your connection and try again.");
      setPending(false);
    }
  }

  return (
    <main className="flex min-h-svh flex-col bg-surface text-surface-foreground scheme-light select-text">
      <header className="px-5.75 py-3.75 max-[481px]:p-3 [@media(max-height:700px)]:pt-1.5 [@media(max-height:700px)]:pb-0">
        <Link
          href="/"
          aria-label="Culio home"
          className="grid size-14 place-items-center rounded-full hover:bg-muted
                     focus-visible:outline-2 focus-visible:outline-offset-5 focus-visible:outline-primary"
        >
          <Image
            src="/assets/culio-logo-icon.svg"
            alt="Culio"
            className="size-14"
            width={56}
            height={56}
            priority
          />
        </Link>
      </header>

      <div
        className="grid flex-1 place-items-center px-6 pt-6 pb-17.5
                   max-[481px]:px-5 max-[481px]:pt-4 max-[481px]:pb-12
                   [@media(max-height:700px)]:pt-2 [@media(max-height:700px)]:pb-4.5"
      >
        <section
          aria-labelledby="admin-login-title"
          className="relative isolate w-full max-w-105 rounded-[28px] border border-input
                     bg-card px-8.5 pt-8.75 pb-7 text-center shadow-[0_3px_5px_#00000002,0_12px_40px_#00000006]
                     max-[481px]:px-5.5 max-[481px]:pt-7 max-[481px]:pb-6.25
                     [@media(max-height:700px)]:pt-6 [@media(max-height:700px)]:pb-5.5"
        >
          <span
            className="inline-flex items-center gap-1.5 rounded-full border border-primary/20
                       bg-primary/5 px-2.75 py-1.75 text-[13px] text-foreground"
          >
            <IconLock stroke={1.7} aria-hidden="true" className="size-3.5 text-primary" />
            Private workspace
          </span>
          <Image
            src="/assets/culio-logo-icon.svg"
            alt=""
            width={88}
            height={88}
            priority
            className="size-22 mx-auto mt-4.75 mb-px block [@media(max-height:700px)]:hidden"
          />
          <h1
            id="admin-login-title"
            className="text-3xl leading-tight font-medium tracking-[-0.06em] [@media(max-height:700px)]:mt-5.5"
          >
            Culio Admin
          </h1>
          <p
            className="mt-3.5 mb-7.25 text-base leading-[1.65] text-muted-foreground
                       [@media(max-height:700px)]:mt-2.5 [@media(max-height:700px)]:mb-5.5"
          >
            Your content. Your customers.
            <br />
            Everything in one place.
          </p>

          <button
            type="button"
            onClick={signIn}
            disabled={pending}
            aria-busy={pending}
            aria-label={buttonLabel}
            className="flex min-h-13.5 w-full cursor-pointer items-center justify-center gap-2.75
                       rounded-full border border-border bg-linear-to-b from-card to-surface px-4.5 py-3.5
                       text-[15px] font-medium shadow-xs transition-[border-color,box-shadow,translate]
                       enabled:hover:border-neutral enabled:hover:shadow-sm
                       focus-visible:outline-2 focus-visible:outline-offset-5 focus-visible:outline-primary
                       disabled:cursor-wait disabled:opacity-65 motion-safe:enabled:hover:-translate-y-px
                       motion-reduce:transition-none"
          >
            {pending ? (
              <Spinner className="size-5" aria-hidden="true" />
            ) : (
              <>
                <FcGoogle className="size-5" aria-hidden="true" />
                {buttonLabel}
              </>
            )}
          </button>

          {notice && (
            <p
              role="alert"
              className="mt-4 rounded-xl bg-destructive/5 px-3.5 py-3 text-sm leading-relaxed wrap-anywhere text-destructive"
            >
              {notice}
            </p>
          )}
          <p
            className="mt-5.5 flex items-center justify-center gap-1.5 text-[13px] text-muted-foreground
                       [@media(max-height:700px)]:mt-4.5"
          >
            <IconLock className="size-3.5" stroke={1.6} aria-hidden="true" />
            For approved administrators only.
          </p>
        </section>
      </div>

      <footer className="px-5 pb-6.5 text-center text-[13px] text-muted-foreground [@media(max-height:700px)]:pb-4">
        Culio’s internal workspace
      </footer>
    </main>
  );
}
