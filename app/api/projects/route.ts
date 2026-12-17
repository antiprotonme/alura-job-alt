import { NextRequest, NextResponse } from "next/server";
import { addProject, getAllProjects, MarketplaceProject } from "../../../lib/projects-store";
import { DisciplineKey } from "../../../lib/oficio-data";

export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url);
  const discipline = (searchParams.get("discipline") || "all") as DisciplineKey;
  const q = (searchParams.get("q") || "").trim().toLowerCase();

  const all = getAllProjects();
  const filtered = all.filter((project) => {
    const matchDisc = discipline === "all" || project.discipline === discipline;
    const haystack = `${project.title} ${project.company} ${project.city} ${project.description} ${project.skills.join(" ")}`.toLowerCase();
    const matchQ = !q || haystack.includes(q);
    return matchDisc && matchQ;
  });

  return NextResponse.json({ projects: filtered, total: filtered.length });
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const title = String(body.title || "").trim();
    const company = String(body.company || "Empresa verificada").trim();
    const city = String(body.city || "Latinoamérica").trim();
    const discipline = (body.discipline || "ingenieria") as DisciplineKey;
    const description = String(body.description || "").trim();
    const timezone = String(body.timezone || "GMT-5 (Bogotá / Lima)").trim();
    const rawSkills = Array.isArray(body.skills) ? body.skills : [];
    const rawMilestones = Array.isArray(body.milestones) ? body.milestones : [];

    if (!title || !description || rawMilestones.length === 0) {
      return NextResponse.json(
        { error: "Completa el título, la descripción y al menos un hito válido." },
        { status: 400 }
      );
    }

    const milestones = rawMilestones.map((m: Record<string, unknown>, idx: number) => ({
      id: `m-${idx + 1}`,
      title: String(m.title || `Hito ${idx + 1}`).trim(),
      days: Math.max(1, Number(m.days) || 5),
      amount: Math.max(100, Number(m.amount) || 500),
    }));

    const newProject: MarketplaceProject = {
      id: `prj-${Date.now()}`,
      title,
      company,
      city,
      discipline,
      description,
      timezone,
      skills: rawSkills.length > 0 ? rawSkills.map(String) : ["Proyecto por hitos", "Custodia Oficio"],
      proposalsCount: 0,
      createdAt: "Publicado recién",
      milestones,
    };

    const saved = addProject(newProject);
    return NextResponse.json({ project: saved }, { status: 201 });
  } catch {
    return NextResponse.json(
      { error: "No pudimos procesar la solicitud. Revisa los campos e intenta de nuevo." },
      { status: 400 }
    );
  }
}
