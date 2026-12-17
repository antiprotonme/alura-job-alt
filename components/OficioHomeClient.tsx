"use client";

import { useEffect, useRef, useState } from "react";
import { DisciplineKey, SpecialistProfile } from "../lib/oficio-data";
import { Header } from "./Header";
import { HeroSection } from "./HeroSection";
import { DisciplinesBand } from "./DisciplinesBand";
import { TalentBento } from "./TalentBento";
import { ProcessSection } from "./ProcessSection";
import { CasesSection } from "./CasesSection";
import { TrustAndFees } from "./TrustAndFees";
import { FooterCta } from "./FooterCta";
import { ModalState, OficioModal } from "./OficioModal";

export function OficioHomeClient() {
  const [theme, setTheme] = useState<"light" | "dark">("light");
  const [activeDiscipline, setActiveDiscipline] = useState<DisciplineKey>("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [milestoneAmount, setMilestoneAmount] = useState(1400);
  const [regionClock, setRegionClock] = useState("GMT-5 (Bogotá / Lima)");
  const [modal, setModal] = useState<ModalState>(null);
  const [toast, setToast] = useState<string>("");
  const toastTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    const current = document.documentElement.getAttribute("data-theme");
    if (current === "dark") setTheme("dark");
  }, []);

  const showToast = (msg: string) => {
    setToast(msg);
    if (toastTimer.current) clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToast(""), 3400);
  };

  const handleToggleTheme = () => {
    const next: "light" | "dark" = theme === "dark" ? "light" : "dark";
    setTheme(next);
    document.documentElement.setAttribute("data-theme", next);
    try {
      localStorage.setItem("oficio-theme", next);
    } catch {}
    showToast(next === "dark" ? "Tema oscuro activado." : "Tema claro activado.");
  };

  const handleSearchTalent = (query: string) => {
    setActiveDiscipline("all");
    setSearchQuery(query);
    document.getElementById("talento")?.scrollIntoView({ behavior: "smooth" });
    showToast(
      query.trim()
        ? `Resultados filtrados para "${query.trim()}".`
        : "Mostrando especialistas disponibles esta semana."
    );
  };

  const handleSelectDiscipline = (discipline: DisciplineKey) => {
    setActiveDiscipline(discipline);
    setSearchQuery("");
  };

  const handleResetFilters = () => {
    setActiveDiscipline("all");
    setSearchQuery("");
    showToast("Mostrando todos los especialistas verificados.");
  };

  const handleOpenProfile = (profile: SpecialistProfile) => {
    setModal({ type: "profile", profile });
  };

  return (
    <>
      <Header
        theme={theme}
        onToggleTheme={handleToggleTheme}
        onOpenModal={(type) =>
          type === "project"
            ? setModal({ type: "project", initialBudget: milestoneAmount })
            : setModal({ type: "login" })
        }
      />

      <main id="inicio">
        <HeroSection
          regionClock={regionClock}
          searchQuery={searchQuery}
          onSearchQueryChange={setSearchQuery}
          onSearchTalent={handleSearchTalent}
          onStartMilestone={(initialTitle) =>
            setModal({ type: "project", initialTitle, initialBudget: milestoneAmount })
          }
          onInspectEscrow={() => setModal({ type: "escrow" })}
        />

        <DisciplinesBand
          activeDiscipline={activeDiscipline}
          onSelectDiscipline={handleSelectDiscipline}
        />

        <TalentBento
          activeDiscipline={activeDiscipline}
          searchQuery={searchQuery}
          onResetFilters={handleResetFilters}
          onOpenProfile={handleOpenProfile}
          onOpenProject={() => setModal({ type: "project", initialBudget: milestoneAmount })}
        />

        <ProcessSection />
        <CasesSection />

        <TrustAndFees
          milestoneAmount={milestoneAmount}
          onMilestoneAmountChange={setMilestoneAmount}
          onUseAmountInProject={() =>
            setModal({ type: "project", initialBudget: milestoneAmount })
          }
        />
      </main>

      <FooterCta
        regionClock={regionClock}
        onChangeRegion={(val) => {
          setRegionClock(val);
          showToast(`Zona horaria ajustada a ${val}.`);
        }}
        onSelectDiscipline={handleSelectDiscipline}
        onOpenModal={(type) =>
          type === "project"
            ? setModal({ type: "project", initialBudget: milestoneAmount })
            : setModal({ type: "apply" })
        }
      />

      <OficioModal
        modal={modal}
        onClose={() => setModal(null)}
        onOpenProject={() => setModal({ type: "project", initialBudget: milestoneAmount })}
        onNotify={showToast}
      />

      <div className={`toast ${toast ? "is-visible" : ""}`} role="status" aria-live="polite">
        {toast}
      </div>
    </>
  );
}
