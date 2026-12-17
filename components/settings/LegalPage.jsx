"use client";

import { useEffect, useRef } from "react";
import Link from "next/link";
import { ArrowLeft, ExternalLink } from "lucide-react";
import { useLocaleStore } from "@/stores/useLocaleStore";
import { useT } from "@/hooks/useT";
import { LEGAL_DOCS, LEGAL_UPDATED } from "@/lib/legalContent.js";
import { SUPPORT_ISSUES_URL } from "@/lib/constants.js";

/**
 * Halaman dokumen legal statis (kebijakan privasi / ketentuan layanan).
 * Isi mengikuti locale aktif; teks hanya tersedia dalam ID & EN.
 */
export default function LegalPage({ docKey }) {
  const t = useT();
  const locale = useLocaleStore((s) => s.locale);
  const scrollRef = useRef(null);

  const bundle = LEGAL_DOCS[docKey] || LEGAL_DOCS.privacy;
  const doc = bundle[locale] || bundle.id;

  useEffect(() => {
    const previous = document.title;
    document.title = `${doc.title} — MokiBox`;
    return () => {
      document.title = previous;
    };
  }, [doc.title]);

  useEffect(() => {
    scrollRef.current?.scrollTo?.({ top: 0 });
  }, [locale]);

  return (
    <div
      ref={scrollRef}
      className="h-full overflow-y-auto bg-moki-bg text-moki-text"
    >
      <header className="sticky top-0 z-20 bg-moki-bg/95 backdrop-blur border-b border-moki-line">
        <div className="relative flex items-center h-12 md:h-14 px-2 md:px-6 max-w-3xl mx-auto">
          <Link
            href="/settings"
            aria-label={t("legal.back")}
            className="w-9 h-9 rounded-full flex items-center justify-center hover:bg-moki-surface"
          >
            <ArrowLeft className="w-5 h-5" />
          </Link>
          <h1 className="absolute left-1/2 -translate-x-1/2 max-w-[70%] truncate text-[15px] md:text-base font-bold">
            {doc.title}
          </h1>
        </div>
      </header>

      <article className="max-w-3xl mx-auto px-4 md:px-6 py-6 pb-28">
        <p className="text-[11px] text-moki-mute">
          {t("legal.lastUpdated", { date: LEGAL_UPDATED[locale] || LEGAL_UPDATED.id })}
        </p>

        <p className="mt-4 text-sm leading-relaxed text-moki-text/90">
          {doc.intro}
        </p>

        {doc.sections.map((section) => (
          <section key={section.heading} className="mt-7">
            <h2 className="text-sm font-bold text-moki-text">
              {section.heading}
            </h2>
            {(section.paragraphs || []).map((paragraph) => (
              <p
                key={paragraph}
                className="mt-2 text-sm leading-relaxed text-moki-text/90"
              >
                {paragraph}
              </p>
            ))}
            {section.bullets?.length ? (
              <ul className="mt-2 list-disc pl-5 space-y-1.5 text-sm leading-relaxed text-moki-text/90">
                {section.bullets.map((bullet) => (
                  <li key={bullet}>{bullet}</li>
                ))}
              </ul>
            ) : null}
          </section>
        ))}

        <section className="mt-8 rounded-2xl border border-moki-line bg-moki-surface p-4">
          <h2 className="text-sm font-bold text-moki-text">
            {t("legal.contactTitle")}
          </h2>
          <p className="mt-2 text-sm leading-relaxed text-moki-text/90">
            {t("legal.contactBody")}
          </p>
          <a
            href={SUPPORT_ISSUES_URL}
            target="_blank"
            rel="noreferrer"
            className="mt-3 inline-flex items-center gap-1.5 text-xs font-semibold text-moki-accent hover:underline"
          >
            {t("legal.contactLink")}
            <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
          </a>
        </section>
      </article>
    </div>
  );
}
