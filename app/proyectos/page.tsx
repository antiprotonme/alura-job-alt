import { getAllProjects } from "../../lib/projects-store";
import { ProjectsBoardClient } from "../../components/ProjectsBoardClient";

export const dynamic = "force-dynamic";

export default function ProyectosPage() {
  const initialProjects = getAllProjects();
  return <ProjectsBoardClient initialProjects={initialProjects} />;
}
