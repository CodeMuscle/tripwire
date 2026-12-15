import Link from "next/link";
import { Button } from "@/components/ui/button";

export default function NotFound() {
  return (
    <div className="pt-16">
      <section aria-labelledby="nf-title" className="panel sweep max-w-2xl space-y-4">
        <p className="fig text-muted-foreground text-sm">404</p>
        <h1 id="nf-title" className="text-3xl">
          No page here
        </h1>
        <p className="text-ink-2 text-[15px]">
          The link may be old. To check a token, paste its contract or ticker on the scan page.
        </p>
        <div className="flex flex-wrap gap-3">
          <Button variant="primary" asChild>
            <Link href="/">Scan a token</Link>
          </Button>
          <Button asChild>
            <Link href="/trending">Trending shortlist</Link>
          </Button>
        </div>
      </section>
    </div>
  );
}
