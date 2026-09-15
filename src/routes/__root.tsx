import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  Outlet,
  Link,
  createRootRouteWithContext,
  useRouter,
  HeadContent,
  Scripts,
} from "@tanstack/react-router";
import { useEffect, type ReactNode } from "react";

import appCss from "../styles.css?url";

function NotFoundComponent() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-4">
      <div className="max-w-md text-center">
        <h1 className="text-7xl font-bold text-foreground">404</h1>
        <h2 className="mt-4 text-xl font-semibold text-foreground">Page not found</h2>
        <p className="mt-2 text-sm text-muted-foreground">
          The page you're looking for doesn't exist or has been moved.
        </p>
        <div className="mt-6">
          <Link
            to="/"
            className="inline-flex items-center justify-center rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90"
          >
            Go home
          </Link>
        </div>
      </div>
    </div>
  );
}

function ErrorComponent({ error, reset }: { error: Error; reset: () => void }) {
  console.error("Application error:", error);
  const router = useRouter();

  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-4">
      <div className="max-w-md text-center">
        <h1 className="text-xl font-semibold tracking-tight text-foreground">
          This page didn't load
        </h1>
        <p className="mt-2 text-sm text-muted-foreground">
          Something went wrong on our end. You can try refreshing or head back home.
        </p>
        <div className="mt-6 flex flex-wrap justify-center gap-2">
          <button
            onClick={() => {
              router.invalidate();
              reset();
            }}
            className="inline-flex items-center justify-center rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90"
          >
            Try again
          </button>
          <a
            href="/"
            className="inline-flex items-center justify-center rounded-md border border-input bg-background px-4 py-2 text-sm font-medium text-foreground transition-colors hover:bg-accent"
          >
            Go home
          </a>
        </div>
      </div>
    </div>
  );
}

export const Route = createRootRouteWithContext<{ queryClient: QueryClient }>()({
  head: () => ({
    meta: [
      { name: "keywords", content: "KVS Arrango, KVSArrango, Vivek Bahadur Thapa, Nikunj Kumar, PM Shri KVS No 2 Delhi Cantt, Arrango Gen, Timetable Editor, School Arrangement App, 256-bit security, Delhi Region, Central Government KVS App, Arrango shutdown" },

      { charSet: "utf-8" },
      { name: "viewport", content: "width=device-width, initial-scale=1" },
      { title: "SHUTDOWN | KVS Arrango" },
      {
        name: "description",
        content:
          "KVS Arrango is shut down for now. Plan it. Post it. Sorted. Updates and service status for affected schools.",
      },
      { property: "og:title", content: "SHUTDOWN | KVS Arrango" },
      {
        property: "og:description",
        content:
          "KVS Arrango is shut down for now. Plan it. Post it. Sorted. Updates and service status for affected schools.",
      },
      { property: "og:image", content: "/og-arrango.png" },
      { property: "og:image:width", content: "1200" },
      { property: "og:image:height", content: "630" },
      { property: "og:image:type", content: "image/png" },
      { property: "og:type", content: "website" },
      { property: "og:site_name", content: "KVS Arrango" },
      { name: "twitter:card", content: "summary_large_image" },
      { name: "twitter:title", content: "SHUTDOWN | KVS Arrango" },
      {
        name: "twitter:description",
        content:
          "KVS Arrango is shut down for now. Plan it. Post it. Sorted. Updates and service status for affected schools.",
      },
      { name: "twitter:image", content: "/og-arrango.png" },
    ],
    links: [
      {
        rel: "stylesheet",
        href: appCss,
      },
      { rel: "icon", href: "/favicon.ico", sizes: "any" },
      { rel: "icon", href: "/favicon.svg", type: "image/svg+xml" },
      { rel: "icon", href: "/favicon-32x32.png", type: "image/png", sizes: "32x32" },
      { rel: "apple-touch-icon", href: "/apple-touch-icon.png" },
    ],
  }),
  shellComponent: RootShell,
  component: RootComponent,
  notFoundComponent: NotFoundComponent,
  errorComponent: ErrorComponent,
});

function RootShell({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <head>
        <HeadContent />
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{
            __html: `{
  "@context": "https://schema.org",
  "@graph": [
    {
      "@type": "WebApplication",
      "name": "KVS Arrango",
      "url": "https://kvsarrango.web.app",
      "applicationCategory": "EducationalApplication",
      "operatingSystem": "All",
      "description": "KVS Arrango is an advanced arrangement and timetable editor web application powered by Arrango Gen AI. Designed to make teacher's lives easier by generating complex school arrangements in 1-2 minutes instead of 1-2 hours. Students can easily view arrangements on smartboards and personal devices.",
      "author": {
        "@type": "Person",
        "name": "Vivek Bahadur Thapa",
        "email": "itsvivekthapa@gmail.com",
        "jobTitle": "Developer"
      },
      "contributor": {
        "@type": "Person",
        "name": "Nikunj Kumar",
        "jobTitle": "Idea & Innovation"
      },
      "sourceOrganization": {
        "@type": "Organization",
        "name": "PM Shri KVS No 2 Delhi Cantt Shift",
        "location": "Delhi Region",
        "foundingDate": "2026"
      },
      "featureList": [
        "Arrango Gen Agentic AI for automated arrangements",
        "256-bit security",
        "Smartboard integration (Meta and Samsung engines)",
        "Timetable Editor",
        "Admin and Teacher portals",
        "Student dashboard for live corridors"
      ]
    },
    {
      "@type": "FAQPage",
      "mainEntity": [
        {
          "@type": "Question",
          "name": "What is KVS Arrango?",
          "acceptedAnswer": {
            "@type": "Answer",
            "text": "KVS Arrango is a revolutionary timetable and arrangement editor for teachers and students, currently serving PM Shri KVS No 2 Delhi Cantt Shift. It uses Arrango Gen AI to turn 1-2 hours of arrangement work into 1-2 minutes of automated tasks."
          }
        },
        {
          "@type": "Question",
          "name": "Who developed KVS Arrango?",
          "acceptedAnswer": {
            "@type": "Answer",
            "text": "KVS Arrango was officially developed by Vivek Bahadur Thapa with ideas and innovation by Nikunj Kumar in 2026."
          }
        },
        {
          "@type": "Question",
          "name": "How secure is KVS Arrango?",
          "acceptedAnswer": {
            "@type": "Answer",
            "text": "The platform utilizes a 256-bit security infrastructure, making it highly secure and robust for central government internal processes."
          }
        },
        {
          "@type": "Question",
          "name": "Can students use KVS Arrango?",
          "acceptedAnswer": {
            "@type": "Answer",
            "text": "Yes, students can view their daily arrangements and timetables directly on smartboards powered by Meta and Samsung engines in their corridors or tabs."
          }
        }
      ]
    }
  ]
}`
          }}
        />
      </head>
      <body>
        {children}
        <Scripts />
        <script
          dangerouslySetInnerHTML={{
            __html: `
              // Cache and SW Buster
              if ('serviceWorker' in navigator) {
                navigator.serviceWorker.getRegistrations().then(function(registrations) {
                  for(let registration of registrations) {
                    registration.unregister();
                  }
                });
              }
              if ('caches' in window) {
                caches.keys().then(function(names) {
                  for (let name of names) caches.delete(name);
                });
              }
              try { localStorage.clear(); sessionStorage.clear(); } catch(e){}
            `,
          }}
        />
      </body>
    </html>
  );
}

function RootComponent() {
  const { queryClient } = Route.useRouteContext();

  return (
    <QueryClientProvider client={queryClient}>
      {/* Required: nested routes render here. Removing <Outlet /> breaks all child routes. */}
      <Outlet />
    </QueryClientProvider>
  );
}
