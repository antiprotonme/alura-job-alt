"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { Header } from "./Header";
import { useOficioThemeAndToast } from "../lib/use-oficio-ui";
import { createClient, isSupabaseConfigured } from "../lib/supabase/client";

interface PublicProfileData {
  fullName: string;
  countryCode: string;
  localCurrency: string;
  verified: boolean;
  headline: string;
  specialty: string;
  bio: string;
  skills: string[];
  ratingAvg: number;
  ratingCount: number;
  cases: Array<{ id: string; title: string; client_sector: string; description: string; tags: string[]; year_label: string }>;
  certs: Array<{ id: string; course_name: string; institution: string; completed_label: string; verification_code: string; verification_status: string }>;
}

export function PublicSpecialistProfileClient({ slug }: { slug: string }) {
  const { theme, toggleTheme } = useOficioThemeAndToast();
  const [data, setData] = useState<PublicProfileData | null>(null);
  const [notFound, setNotFound] = useState(false);

  useEffect(() => {
    async function load() {
      if (!isSupabaseConfigured()) {
        setNotFound(true);
        return;
      }
      const supabase = createClient();
      const { data: sp } = await supabase
        .from("specialist_profiles")
        .select("user_id, headline, specialty, bio, skills, rating_avg, rating_count")
        .eq("public_slug", slug)
        .maybeSingle();

      if (!sp) {
        setNotFound(true);
        return;
      }

      const [profRes, casesRes, certsRes] = await Promise.all([
        supabase.from("profiles").select("full_name, country_code, local_currency, identity_verified").eq("id", sp.user_id).single(),
        supabase.from("portfolio_cases").select("id, title, client_sector, description, tags, year_label").eq("specialist_id", sp.user_id).order("created_at", { ascending: false }),
        supabase.from("specialist_certificates").select("id, course_name, institution, completed_label, verification_code, verification_status").eq("specialist_id", sp.user_id).order("created_at", { ascending: false }),
      ]);

      setData({
        fullName: profRes.data?.full_name || "Especialista Oficio",
        countryCode: profRes.data?.country_code || "BO",
        localCurrency: profRes.data?.local_currency || "BOB",
        verified: Boolean(profRes.data?.identity_verified),
        headline: sp.headline || "Especialista en Oficio",
        specialty: sp.specialty || "",
        bio: sp.bio || "",
        skills: sp.skills || [],
        ratingAvg: Number(sp.rating_avg || 0),
        ratingCount: Number(sp.rating_count || 0),
        cases: (casesRes.data as PublicProfileData["cases"]) || [],
        certs: (certsRes.data as PublicProfileData["certs"]) || [],
      });
    }
    load();
  }, [slug]);

  return (
    <>
      <Header theme={theme} onToggleTheme={toggleTheme} />
      <main id="inicio" className="container" style={{ padding: "3rem 1rem 5rem", maxWidth: "980px" }}>
        {notFound ? (
          <div className="auth-card">
            <h1 className="sp-title">Perfil no encontrado</h1>
            <p className="sp-muted" style={{ margin: "0.75rem 0 1.25rem" }}>No existe un especialista con el identificador <code>{slug}</code>.</p>
            <Link href="/talento" className="btn btn-primary">Explorar talento</Link>
          </div>
        ) : !data ? (
          <p className="sp-muted">Cargando perfil público...</p>
        ) : (
          <div className="sp-stack">
            <section className="sp-panel">
              <div className="sp-panel-body">
                <div style={{ display: "flex", justifyContent: "space-between", flexWrap: "wrap", gap: "1rem" }}>
                  <div>
                    <h1 className="sp-title">{data.fullName}</h1>
                    <p style={{ fontWeight: 600, color: "var(--azure-deep)", marginTop: "4px" }}>{data.headline}</p>
                    <p className="sp-muted">{data.specialty} · País: {data.countryCode} ({data.localCurrency} / USD)</p>
                  </div>
                  <div style={{ display: "flex", gap: "0.5rem", alignItems: "center" }}>
                    {data.verified && <span className="sp-badge sp-badge-blue">Verificado ✓</span>}
                    <span className="sp-badge sp-badge-orange">{data.ratingAvg.toFixed(1)} ★ ({data.ratingCount})</span>
                  </div>
                </div>
                {data.bio && <p style={{ lineHeight: 1.6, color: "var(--text-secondary)" }}>{data.bio}</p>}
                {data.skills.length > 0 && (
                  <div className="sp-tags">
                    {data.skills.map((s) => <span key={s} className="sp-badge sp-badge-blue">{s}</span>)}
                  </div>
                )}
              </div>
            </section>

            <h2 className="sp-section-h2">Portafolio ({data.cases.length})</h2>
            <div className="sp-cases-grid">
              {data.cases.length === 0 ? (
                <p className="sp-muted">Aún no ha publicado casos en su portafolio.</p>
              ) : (
                data.cases.map((c) => (
                  <article key={c.id} className="sp-panel">
                    <div className="sp-panel-body">
                      <strong>{c.title}</strong>
                      <span className="sp-muted">{c.client_sector} · {c.year_label}</span>
                      <p className="sp-muted">{c.description}</p>
                      <div className="sp-tags">
                        {(c.tags || []).map((t) => <span key={t} className="sp-badge sp-badge-blue">{t}</span>)}
                      </div>
                    </div>
                  </article>
                ))
              )}
            </div>

            <h2 className="sp-section-h2">Cursos recientes y certificados ({data.certs.length})</h2>
            <div className="sp-certs-grid">
              {data.certs.length === 0 ? (
                <p className="sp-muted">Aún no registra cursos o certificados.</p>
              ) : (
                data.certs.map((cert) => (
                  <article key={cert.id} className="sp-item-row sp-surface">
                    <div>
                      <strong>{cert.course_name}</strong>
                      <div className="sp-muted">{cert.institution} · {cert.completed_label}</div>
                      <div className="sp-muted">Certificado: <code>{cert.verification_code}</code></div>
                    </div>
                    <span className="sp-badge sp-badge-blue">
                      {cert.verification_status === "verified" ? "Verificado ✓" : "En validación"}
                    </span>
                  </article>
                ))
              )}
            </div>
          </div>
        )}
      </main>
    </>
  );
}
