import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  Outlet,
  Link,
  createRootRouteWithContext,
  useRouter,
  HeadContent,
  Scripts,
  type ErrorComponentProps,
} from "@tanstack/react-router";
import { ArrowLeft, RotateCw } from "lucide-react";
import { useEffect, type ReactNode } from "react";

import appCss from "../styles.css?url";
import { Footer } from "../components/Footer";
import { Header } from "../components/Header";
import { Marquee } from "../components/Marquee";
import { ToastProvider } from "../components/Toast";
import { Button, buttonVariants } from "../components/ui/button";
import { copy } from "../lib/copy";
import { iconProps } from "../lib/icons";
import { reportLovableError } from "../lib/lovable-error-reporting";

const FONTS_URL =
  "https://fonts.googleapis.com/css2?family=Onest:wght@400;500;600&family=Unbounded:wght@700;800&display=swap";

function NotFoundComponent() {
  useEffect(() => {
    document.title = copy.meta.notFoundTitle;
  }, []);

  return (
    <div className="mx-auto max-w-[1120px] px-4 py-10 sm:py-16">
      <div className="sticker flex flex-col items-start gap-5 rounded-[20px] bg-sky p-6 sm:p-10">
        <p className="sticker inline-block -rotate-3 rounded-2xl bg-yellow px-5 py-2 font-display text-5xl font-extrabold sm:text-7xl">
          {copy.notFound.code}
        </p>
        <h1>{copy.notFound.title}</h1>
        <p className="max-w-xl text-lg">{copy.notFound.text}</p>
        <Link to="/" className={buttonVariants({ variant: "default" })}>
          <ArrowLeft {...iconProps} />
          {copy.notFound.link}
        </Link>
      </div>
    </div>
  );
}

function ErrorComponent({ error, reset }: ErrorComponentProps) {
  console.error(error);
  const router = useRouter();
  useEffect(() => {
    reportLovableError(error, { boundary: "tanstack_root_error_component" });
  }, [error]);

  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-4">
      <div className="sticker flex max-w-md flex-col items-start gap-4 rounded-[20px] bg-pink p-6">
        <h1 className="!text-3xl">{copy.crash.title}</h1>
        <p>{copy.crash.text}</p>
        <div className="flex flex-wrap gap-3">
          <Button
            onClick={() => {
              router.invalidate();
              reset();
            }}
          >
            <RotateCw {...iconProps} />
            {copy.common.retry}
          </Button>
          <a href="/" className={buttonVariants({ variant: "outline" })}>
            {copy.notFound.link}
          </a>
        </div>
      </div>
    </div>
  );
}

export const Route = createRootRouteWithContext<{ queryClient: QueryClient }>()({
  head: () => ({
    // Each content route, / included, must still set its own head(). Never add og:image or
    // twitter:image here: every page without its own would inherit the root's preview image.
    meta: [
      { charSet: "utf-8" },
      { name: "viewport", content: "width=device-width, initial-scale=1" },
      { title: copy.meta.rootTitle },
      { name: "description", content: copy.meta.rootDescription },
      { property: "og:title", content: copy.meta.rootTitle },
      { property: "og:description", content: copy.meta.rootDescription },
      { property: "og:type", content: "website" },
      { property: "og:locale", content: "ru_RU" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
    links: [
      { rel: "preconnect", href: "https://fonts.googleapis.com" },
      { rel: "preconnect", href: "https://fonts.gstatic.com", crossOrigin: "anonymous" },
      { rel: "stylesheet", href: FONTS_URL },
      {
        rel: "stylesheet",
        href: appCss,
      },
      { rel: "icon", href: "/favicon.svg", type: "image/svg+xml" },
    ],
  }),
  shellComponent: RootShell,
  component: RootComponent,
  notFoundComponent: NotFoundComponent,
  errorComponent: ErrorComponent,
});

function RootShell({ children }: { children: ReactNode }) {
  return (
    <html lang="ru">
      <head>
        <HeadContent />
      </head>
      <body>
        {children}
        <Scripts />
      </body>
    </html>
  );
}

function RootComponent() {
  const { queryClient } = Route.useRouteContext();

  return (
    <QueryClientProvider client={queryClient}>
      <ToastProvider>
        <div className="flex min-h-screen flex-col pb-[var(--bottom-bar,0px)]">
          <Marquee />
          <Header />
          <main className="flex-1">
            {/* Required: nested routes render here. Removing <Outlet /> breaks all child routes. */}
            <Outlet />
          </main>
          <Footer />
        </div>
      </ToastProvider>
    </QueryClientProvider>
  );
}
