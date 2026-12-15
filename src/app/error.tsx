"use client";

import Link from "next/link";
import { useEffect } from "react";
import { Button } from "@/components/ui/button";

/** Shown when a page throws while rendering. The data sources failing is not this: they show "not checked". */
export default function ErrorPage({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => {
    console.error(error);
  }, [error]);
  return (
    <div className="pt-16">
      <section aria-labelledby="err-title" className="panel sweep max-w-2xl space-y-4">
        <p className="text-red text-sm font-medium">Something broke on this page</p>
        <h1 id="err-title" className="text-3xl">
          Tripwire hit an error drawing this screen
        </h1>
        <p className="text-ink-2 text-[15px]">
          Nothing was scored and nothing was saved. Try again, and if it keeps happening, reload the page.
          {error.digest ? (
            <>
              {" "}
              Reference <span className="fig">{error.digest}</span>.
            </>
          ) : null}
        </p>
        <div className="flex flex-wrap gap-3">
          <Button variant="primary" onClick={reset}>
            Try again
          </Button>
          <Button asChild>
            <Link href="/">Back to scan</Link>
          </Button>
        </div>
      </section>
    </div>
  );
}
