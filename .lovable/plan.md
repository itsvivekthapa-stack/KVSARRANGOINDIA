# SEO Foundation + Logo Balance Fix

Scope is strictly limited to SEO meta/structured data, two static files, Firebase headers, semantic homepage content, the student page title, the homepage logo size, and a verification of the student footer credit line. No auth, Supabase, routing, generator, or business logic touched.

## 1. `index.html` — full head replacement

Replace everything inside `<head>` with the SEO-rich version from the prompt:

- New keyword-optimized `<title>` and `<meta name="description">`
- `keywords`, `robots`, `author`, `language`, `geo.*` meta tags
- `<link rel="canonical" href="https://kvsarrango.web.app/">`
- Full Open Graph + Twitter card set using `https://kvsarrango.web.app/arrango-icon-512.png`
- Existing PWA/Apple/theme-color meta + favicon + manifest links (kept, query strings `?v=6`)
- Inline `<script type="application/ld+json">` with `@graph` containing `EducationalOrganization`, `WebSite` (with `SearchAction` → `/student`), and `WebPage` + `BreadcrumbList`
- Body stays untouched (keeps `<div id="root">` + `/src/main.tsx` module script)

## 2. `public/robots.txt` — replace

New content allows `/` and `/student`, disallows `/admin`, `/admin/`, `/auth`, `/forgot-password`, `/reset-password`. Adds dedicated `Googlebot` and `Bingbot` blocks. Adds `Sitemap: https://kvsarrango.web.app/sitemap.xml`.

## 3. `public/sitemap.xml` — create

New XML sitemap with two `<url>` entries (`/` priority 1.0 daily, `/student` priority 0.9 daily), lastmod `2026-06-09`, with `image:image` namespace block on the homepage entry pointing at `/arrango-icon-512.png`.

## 4. `firebase.json` — extend headers

Add two new objects to the existing `hosting.headers` array (existing rules preserved):

- `/sitemap.xml` → `Content-Type: application/xml; charset=UTF-8`, `Cache-Control: public, max-age=3600`
- `/robots.txt` → `Content-Type: text/plain; charset=UTF-8`, `Cache-Control: public, max-age=3600`

## 5. `src/pages/Index.tsx` — semantic content + logo size

- Change the main school heading to:
`<h1>PM SHRI Kendriya Vidyalaya No. 2, Delhi Cantt — Shift II</h1>` (kept inside current styled wrapper so visuals don't change; subtitle line "Delhi Cantt · Shift II" stays as supporting text below).
- Reduce combined logo height from `h-28 sm:h-36 lg:h-40` to `**h-24 sm:h-28 lg:h-32**`.
- Add a new `<section aria-label="About KVS Arrango">` placed inside `<main>`, directly above `<SiteFooter />`, styled with existing muted utility classes (small, centered, `text-muted-foreground`, `max-w-2xl mx-auto`, real visible DOM — no hidden/aria-hidden tricks). Contains:
  - `<h2>` "KVS Arrango — Official Arrangement Portal"
  - Paragraph describing the portal (PM SHRI KV No. 2, Delhi Cantt, Shift II, today's arrangement, substitute duty, class schedules)
  - Paragraph naming KVS as parent body + alt names (KVS Arrangement Portal, Arrango Portal, KV Arrango, KVS Daily Arrangement)

## 6. `src/pages/Student.tsx` — title + verify footer

- Change `useDocumentTitle("Student Portal")` to:
`useDocumentTitle("Today's Arrangement — KVS Arrango | PM SHRI KV No. 2 Delhi Cantt");`
- Verify the footer already renders `<SiteFooter home />` (per current code) so the credit line reads "Developed & Programmed by Vivek Thapa · Idea by Nikunj Kumar". No change needed if already present; the plan confirms this.

## Files touched

1. `index.html`
2. `public/robots.txt`
3. `public/sitemap.xml` (new)
4. `firebase.json`
5. `src/pages/Index.tsx`
6. `src/pages/Student.tsx`

## Not touched

Auth, Supabase, routing, arrangement generator, admin pages, SiteHeader, SiteFooter, CreditLine, manifest, icon binaries, Vite config.  
  


This prompt covers two separate improvements. Read both completely before touching any code. Do not modify anything outside of what is listed. No Firebase logic, no Supabase, no auth, no arrangement generator, no routing changes beyond what is described.  
  
PART B — Full SEO Implementation for Google Discoverability  
Background: KVS Arrango is a React SPA deployed on Firebase Hosting at kvsarrango.web.app. Right now, when anyone searches Google for "KVS Arrango", "KVS Arrangement", "Kendriya Vidyalaya No 2 Delhi Cantt arrangement" or any variation, the site does not appear at all. This is because Google's crawler sees an almost-empty JavaScript shell with no readable semantic content, no structured data, no sitemap, and inadequate meta tags. This fix implements a full technical SEO foundation so the site ranks for every relevant search variation.  
Target search terms to rank for (primary):  
KVS Arrango · KVS Arrangement · KVS Arrango Portal · Arrango Portal · PM SHRI KV No 2 Delhi Cantt Arrangement · Kendriya Vidyalaya No 2 Delhi Cantt · KV No 2 Delhi Cantt Arrangement · KVS No 2 Delhi Cantt Shift 2 Arrangement · KVS Daily Arrangement Sheet · KVS Teacher Arrangement  
Typo and acoustic variation targets:  
KVS Erango · KVS Arango · KVS Errango · KV Arrango · KVS Arrange Portal · KV Arrangement Portal · Kendriya Vidyalaya Arrangement Portal · KVS Arrangment · KVS Arrrangement · KV No 2 Delhi Arrangement · KVS Delhi Cantt Arrangement · Arrango KVS · Arrango School Portal  
  
SEO Fix 1 — Rewrite index.html head section completely  
Replace everything between <head> and </head> with the following. Keep the existing <script type="module" src="/src/main.tsx"></script> at the bottom of the body. Do not remove any existing Vite or React build hooks.  
html<head>  
  <meta charset="UTF-8" />  
  <meta name="viewport" content="width=device-width, initial-scale=1.0, viewport-fit=cover" />  
  
  <!-- Primary SEO -->  
  <title>KVS Arrango — Daily Teacher Arrangement Portal | PM SHRI Kendriya Vidyalaya No. 2 Delhi Cantt Shift II</title>  
  <meta name="description" content="Official daily teacher arrangement portal for PM SHRI Kendriya Vidyalaya No. 2, Delhi Cantt, Shift II. View today's arrangement sheet, class duty assignments, and substitute teacher schedules. Searched as KVS Arrango, KVS Arrangement, KVS Arrango Portal, Arrango Portal, KV No 2 Delhi Cantt." />  
  <meta name="keywords" content="KVS Arrango, KVS Arrangement, KVS Arrango Portal, Arrango Portal, KV Arrango, KVS Erango, KVS Arango, KVS Errango, KV Arrangement Portal, Kendriya Vidyalaya Arrangement, KVS Daily Arrangement, PM SHRI KV No 2 Delhi Cantt, PM SHRI KVS No 2 Delhi Cantt, Kendriya Vidyalaya No 2 Delhi Cantt, KV No 2 Delhi Cantt, KVS No 2 Delhi Cantt, KV2 Delhi Cantt Arrangement, Delhi Cantt KVS Arrangement, KVS Delhi Cantt Shift 2, KVS Teacher Arrangement Sheet, KVS Arrangement Sheet Today, Kendriya Vidyalaya Teacher Arrangement, KVS Arrangment, KVS Arrangement Portal, KV Arrangement Sheet" />  
  <meta name="robots" content="index, follow, max-snippet:-1, max-image-preview:large, max-video-preview:-1" />  
  <meta name="author" content="Kendriya Vidyalaya Sangathan — PM SHRI KV No. 2 Delhi Cantt" />  
  <meta name="language" content="en-IN" />  
  <meta name="geo.region" content="IN-DL" />  
  <meta name="geo.placename" content="Delhi Cantonment, New Delhi, India" />  
  <link rel="canonical" href="https://kvsarrango.web.app/" />  
  
  <!-- Open Graph (Facebook, WhatsApp, LinkedIn previews) -->  
  <meta property="og:type" content="website" />  
  <meta property="og:url" content="https://kvsarrango.web.app/" />  
  <meta property="og:title" content="KVS Arrango — Daily Arrangement Portal | PM SHRI Kendriya Vidyalaya No. 2 Delhi Cantt" />  
  <meta property="og:description" content="Official daily teacher arrangement portal for PM SHRI Kendriya Vidyalaya No. 2, Delhi Cantt, Shift II. View today's arrangement, class duty, and substitute assignments." />  
  <meta property="og:image" content="https://kvsarrango.web.app/arrango-icon-512.png" />  
  <meta property="og:image:width" content="512" />  
  <meta property="og:image:height" content="512" />  
  <meta property="og:image:alt" content="KVS Arrango — Official Arrangement Portal Logo" />  
  <meta property="og:site_name" content="KVS Arrango" />  
  <meta property="og:locale" content="en_IN" />  
  
  <!-- Twitter / X Card -->  
  <meta name="twitter:card" content="summary_large_image" />  
  <meta name="twitter:title" content="KVS Arrango — Daily Teacher Arrangement Portal" />  
  <meta name="twitter:description" content="Official daily teacher arrangement portal for PM SHRI Kendriya Vidyalaya No. 2, Delhi Cantt, Shift II." />  
  <meta name="twitter:image" content="https://kvsarrango.web.app/arrango-icon-512.png" />  
  
  <!-- PWA and mobile -->  
  <meta name="application-name" content="KVS Arrango" />  
  <meta name="apple-mobile-web-app-title" content="KVS Arrango" />  
  <meta name="apple-mobile-web-app-capable" content="yes" />  
  <meta name="apple-mobile-web-app-status-bar-style" content="default" />  
  <meta name="mobile-web-app-capable" content="yes" />  
  <meta name="theme-color" content="#0b1e4a" />  
  
  <!-- Favicons -->  
  <link rel="icon" type="image/png" sizes="any" href="/favicon.png?v=6" />  
  <link rel="icon" type="image/png" sizes="192x192" href="/arrango-icon-192.png?v=6" />  
  <link rel="icon" type="image/png" sizes="512x512" href="/arrango-icon-512.png?v=6" />  
  <link rel="manifest" href="/manifest.webmanifest" />  
  <link rel="apple-touch-icon" href="/apple-touch-icon.png?v=6" />  
  
  <!-- JSON-LD Structured Data — place this as a raw inline script, not in React -->  
  <script type="application/ld+json">  
  {  
    "@context": "https://schema.org",  
    "@graph": [  
      {  
        "@type": "EducationalOrganization",  
        "@id": "https://kvsarrango.web.app/#organization",  
        "name": "PM SHRI Kendriya Vidyalaya No. 2 Delhi Cantt",  
        "alternateName": [  
          "KV No. 2 Delhi Cantt",  
          "KVS No. 2 Delhi Cantt",  
          "PM SHRI KV 2 Delhi Cantt",  
          "Kendriya Vidyalaya Delhi Cantt Shift II",  
          "KV2 Delhi Cantt"  
        ],  
        "url": "https://kvsarrango.web.app",  
        "description": "PM SHRI Kendriya Vidyalaya No. 2, Delhi Cantt, Shift II. Daily teacher arrangement portal — KVS Arrango.",  
        "address": {  
          "@type": "PostalAddress",  
          "streetAddress": "Delhi Cantonment",  
          "addressLocality": "New Delhi",  
          "addressRegion": "Delhi",  
          "postalCode": "110010",  
          "addressCountry": "IN"  
        },  
        "parentOrganization": {  
          "@type": "Organization",  
          "name": "Kendriya Vidyalaya Sangathan",  
          "alternateName": "KVS",  
          "url": "https://kvsangathan.nic.in"  
        }  
      },  
      {  
        "@type": "WebSite",  
        "@id": "https://kvsarrango.web.app/#website",  
        "url": "https://kvsarrango.web.app",  
        "name": "KVS Arrango",  
        "alternateName": ["KVS Arrangement Portal", "KV Arrango", "Arrango Portal"],  
        "description": "Daily teacher arrangement portal for PM SHRI Kendriya Vidyalaya No. 2 Delhi Cantt Shift II",  
        "inLanguage": "en-IN",  
        "publisher": {  
          "@id": "https://kvsarrango.web.app/#organization"  
        },  
        "potentialAction": {  
          "@type": "SearchAction",  
          "target": {  
            "@type": "EntryPoint",  
            "urlTemplate": "https://kvsarrango.web.app/student"  
          },  
          "query-input": "required name=search_term_string"  
        }  
      },  
      {  
        "@type": "WebPage",  
        "@id": "https://kvsarrango.web.app/#webpage",  
        "url": "https://kvsarrango.web.app",  
        "name": "KVS Arrango — Daily Teacher Arrangement Portal",  
        "isPartOf": { "@id": "https://kvsarrango.web.app/#website" },  
        "about": { "@id": "https://kvsarrango.web.app/#organization" },  
        "description": "Access today's daily teacher arrangement sheet for PM SHRI Kendriya Vidyalaya No. 2, Delhi Cantt, Shift II. Official KVS Arrango portal.",  
        "breadcrumb": {  
          "@type": "BreadcrumbList",  
          "itemListElement": [  
            {  
              "@type": "ListItem",  
              "position": 1,  
              "name": "Home",  
              "item": "https://kvsarrango.web.app"  
            },  
            {  
              "@type": "ListItem",  
              "position": 2,  
              "name": "Student Arrangement View",  
              "item": "https://kvsarrango.web.app/student"  
            }  
          ]  
        }  
      }  
    ]  
  }  
    
  
  
SEO Fix 2 — Replace public/robots.txt completely  
Delete the existing public/robots.txt and create a new one with exactly this content:  
User-agent: *  
Allow: /  
Allow: /student  
Disallow: /admin  
Disallow: /admin/  
Disallow: /auth  
Disallow: /forgot-password  
Disallow: /reset-password  
  
User-agent: Googlebot  
Allow: /  
Allow: /student  
Crawl-delay: 0  
  
User-agent: Bingbot  
Allow: /  
Allow: /student  
  
Sitemap: https://kvsarrango.web.app/sitemap.xml  
  
SEO Fix 3 — Create public/sitemap.xml (new file)  
This file does not currently exist. Create it at public/sitemap.xml with this exact content:  
xml  
  
    
    https://kvsarrango.web.app/  
    2026-06-09  
    daily  
    1.0  
      
      https://kvsarrango.web.app/arrango-icon-512.png  
      KVS Arrango — PM SHRI Kendriya Vidyalaya No. 2 Delhi Cantt  
      
  
    
    https://kvsarrango.web.app/student  
    2026-06-09  
    daily  
    0.9  
  
  
  
SEO Fix 4 — Update firebase.json headers section  
In firebase.json, add headers for the two new SEO files inside the existing "headers" array. Add these two objects alongside the existing ones:  
json{  
  "source": "/sitemap.xml",  
  "headers": [  
    { "key": "Content-Type", "value": "application/xml; charset=UTF-8" },  
    { "key": "Cache-Control", "value": "public, max-age=3600" }  
  ]  
},  
{  
  "source": "/robots.txt",  
  "headers": [  
    { "key": "Content-Type", "value": "text/plain; charset=UTF-8" },  
    { "key": "Cache-Control", "value": "public, max-age=3600" }  
  ]  
}  
  
SEO Fix 5 — Add semantic crawlable content to src/pages/Index.tsx  
This is the most important fix for actual Google ranking. Right now Google's crawler lands on the homepage and sees almost no readable text — just two buttons. We need real, semantic, keyword-rich text content in the DOM.  
In Index.tsx, add the following two things without changing the visual design of the existing layout:  
First — ensure the school name heading uses a proper 

 tag. Find wherever the school name and shift info are currently displayed on the homepage (the "PM SHRI KVS No. 2", "Delhi Cantt", "Shift II" text block). If these are rendered as 

 or 

 tags, change the most prominent school name line to an 

 tag styled to match the current appearance. The text of that 

 should be: "PM SHRI Kendriya Vidyalaya No. 2, Delhi Cantt — Shift II". This is critical for Google to understand what this page is about.  
Second — add a visually subtle but semantically full description section at the bottom of the page's  element, immediately above the . It should be styled to match the site's calm, clean aesthetic — small text, muted colour, centered, unobtrusive — but it must be real rendered HTML that Google can read. Use the following content and style it using existing utility classes from the design system:  
tsx

  
    KVS Arrango — Official Arrangement Portal  
  

  
    KVS Arrango is the official daily teacher arrangement portal for{" "}  
    PM SHRI Kendriya Vidyalaya No. 2, Delhi Cantonment, Shift II.  
    Teachers, students, and parents can access today's arrangement sheet,  
    substitute duty assignments, and class schedules published by the school administration.  
  

  
    This portal is maintained by{" "}  
    Kendriya Vidyalaya Sangathan (KVS) — an autonomous body under  
    the Ministry of Education, Government of India. Also known as KVS Arrangement  
    Portal, Arrango Portal, KV Arrango, and KVS Daily Arrangement.  
  

  
Do not add display: none, visibility: hidden, opacity: 0, or aria-hidden="true" to this section. It must be fully visible in the DOM and renderable. Subtle muted styling is fine and correct — hidden text is a Google penalty.  
  
SEO Fix 6 — Add semantic page title to src/pages/Student.tsx  
In Student.tsx, the useDocumentTitle("Student Portal") hook sets the browser tab to just "Student Portal". Change this to:  
tsuseDocumentTitle("Today's Arrangement — KVS Arrango | PM SHRI KV No. 2 Delhi Cantt");  
This improves the Google listing description for the student view URL.  
  
Completion checklist — reply with every item confirmed  
Files modified:  
1. [list each]  
  
Confirmation:[ ] index.html head fully replaced with new SEO version including JSON-LD script  
[ ] public/robots.txt replaced with new version pointing to sitemap  
[ ] public/sitemap.xml created as a new file  
[ ] firebase.json headers updated with sitemap.xml and robots.txt content-type rules  
[ ] Index.tsx has a proper 

 for the school name  
[ ] Index.tsx has the semantic "About KVS Arrango" section above SiteFooter  
[ ] Student.tsx useDocumentTitle updated to full keyword title  
[ ] npm run build completes with zero errors  
[ ] No Firebase logic, Supabase, auth, routing, or data files touched  
  
AND LAST FOOTER CREDIT LINE OF STUDENT VIEW AS I NEEED CREDIT LINE SAME AS IN HOMEPAGE BE ON STUDENT AS IN HOMEPAGE IT IS LIKE THIS:- Developed & Programmed by Vivek Bahadur Thapa  Idea by Nikunj Kumar  
JUST LIKE THHIS I NEED IN ONE STUDENT REPLACE OLD WITH THIS NEW :- ONLY FOR STUDENT VIEW :- Developed & Programmed by Vivek Bahadur Thapa · Idea by Nikunj Kumar  
  
Issue 1 (main): The KVS + PM SHRI combined logo is now too large — previously the image had 30% transparent padding making it look tiny, now that padding is cropped and the full logo shows at full size. It went from too small to too big. Need to dial it back to a balanced size.

Issue 2 (minor I can see): There is a lot of empty whitespace between the Student/Admin cards and the footer. Reducing the logo will naturally help this balance out.

Everything else looks great — the ARRANGO header wordmark is perfect, the school name and subtitle look clean, the Student/Admin cards look sharp, and the footer credit line with the KVS ARRANGO · V1.0.2 badge looks exactly right.

Lovable Prompt — Copy and paste this

This is a single, targeted fix. Do not change anything other than what is listed.

File: src/pages/Index.tsx

The KVS combined logo image is currently rendering too large. The transparent padding that was previously making it look small has been removed (which was correct), but the height class is now too generous, making the logos dominate the entire top section of the page.

Change the height class on the combined logo <img> element from whatever it currently is to:

h-24 sm:h-28 lg:h-32

This gives 96px on mobile, 112px on tablet, and 128px on desktop — large enough to feel prestigious and official, but balanced so the school name, Student and Admin cards, and the rest of the page all have proper breathing room. The logo should feel like institutional branding, not a banner.

Do not change anything else — not the image source, not any other class, not the school name, not the cards, not the footer, not any other file.

After the change, visually verify:

The KVS emblem and PM SHRI logo are clearly readable at the new size

The school name "PM SHRI Kendriya Vidyalaya No. 2" sits comfortably below the logo

The Student and Admin cards are visible without excessive scrolling on a laptop screen

The overall page feels balanced top to bottom