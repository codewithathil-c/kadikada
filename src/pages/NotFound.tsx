import { Link, useLocation, useNavigate } from "react-router-dom";
import { ArrowLeft, ArrowRight, Heart, Home, LayoutGrid, ReceiptText } from "lucide-react";
import { Button } from "@/components/ui/button";
import { T } from "@/lib/strings";

type NotFoundProps = {
  home?: string;
  standalone?: boolean;
  showCustomerLinks?: boolean;
};

export default function NotFound({
  home = "/",
  standalone = false,
  showCustomerLinks = false,
}: NotFoundProps) {
  const navigate = useNavigate();
  const { pathname } = useLocation();

  return (
    <div className={standalone ? "flex min-h-dvh flex-col bg-cream" : "flex min-h-[70vh] flex-col"}>
      {standalone && (
        <header className="bg-brand px-5 py-3.5 text-white shadow-sm">
          <div className="mx-auto flex max-w-5xl items-center justify-between">
            <Link to={home} className="flex items-center gap-2 text-lg font-extrabold tracking-tight">
              <span>{T.app.name}</span>
            </Link>
            <Link
              to={home}
              className="rounded-full bg-white px-4 py-1.5 text-xs font-bold text-brand shadow-sm transition hover:bg-white/90"
            >
              Back to Home
            </Link>
          </div>
        </header>
      )}

      <div className="relative flex flex-1 items-center justify-center px-5 py-10">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 mx-auto max-w-2xl rounded-full bg-brand-100/35 blur-3xl"
        />

        <div className="relative mx-auto flex w-full max-w-4xl flex-col items-center gap-6 md:flex-row md:gap-12">
          <div className="flex shrink-0 items-center justify-center md:w-[46%]">
            <img
              src="/avatars/error-404.png"
              alt="404 Not Found"
              className="h-64 w-auto object-contain select-none sm:h-72 md:h-80"
              draggable={false}
            />
          </div>

          <div className="flex flex-1 flex-col items-center text-center md:items-start md:text-left">
            <span className="mb-4 inline-flex items-center rounded-full bg-brand-100 px-3.5 py-1 text-[11px] font-bold uppercase tracking-widest text-brand">
              Error 404 &bull; Page Not Found
            </span>

            <h1 className="text-3xl font-extrabold leading-[1.1] tracking-tight text-ink sm:text-4xl md:text-[42px]">
              Oops! This page doesn&apos;t exist.
            </h1>

            <p className="mt-3.5 max-w-md text-sm leading-relaxed text-muted sm:text-base">
              The path{" "}
              <code className="rounded bg-black/5 px-1.5 py-0.5 text-xs font-semibold text-ink">
                {pathname}
              </code>{" "}
              could not be found, was moved, or is no longer available.
            </p>

            <div className="mt-7 flex flex-wrap items-center justify-center gap-3 md:justify-start">
              <Link to={home}>
                <Button size="lg" className="rounded-full bg-brand px-6 text-white shadow-sm hover:bg-brand/90">
                  <Home className="h-4 w-4" />
                  Back to Home
                  <ArrowRight className="h-4 w-4" />
                </Button>
              </Link>
              <Button
                size="lg"
                variant="outline"
                className="rounded-full border-brand/20 bg-white px-6 text-brand hover:bg-brand-50"
                onClick={() => navigate(-1)}
              >
                <ArrowLeft className="h-4 w-4" />
                Go Back
              </Button>
            </div>

            {showCustomerLinks && (
              <div className="mt-8 w-full max-w-md border-t border-black/10 pt-5">
                <p className="mb-3 text-xs font-bold text-ink/70">Quick Links</p>
                <div className="flex flex-wrap items-center justify-center gap-y-2 text-xs font-medium text-muted md:justify-start">
                  <Link to="/" className="inline-flex items-center gap-1.5 pr-4 transition hover:text-ink">
                    <LayoutGrid className="h-3.5 w-3.5" />
                    Menu
                  </Link>
                  <Link
                    to="/orders"
                    className="inline-flex items-center gap-1.5 border-l border-black/10 px-4 transition hover:text-ink"
                  >
                    <ReceiptText className="h-3.5 w-3.5" />
                    My Orders
                  </Link>
                  <Link
                    to="/favourites"
                    className="inline-flex items-center gap-1.5 border-l border-black/10 pl-4 transition hover:text-ink"
                  >
                    <Heart className="h-3.5 w-3.5" />
                    Saved Snacks
                  </Link>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
