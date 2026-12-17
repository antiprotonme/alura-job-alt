import { DisciplineKey } from "./oficio-data";

export interface ProjectMilestone {
  id: string;
  title: string;
  days: number;
  amount: number;
}

export interface MarketplaceProject {
  id: string;
  title: string;
  company: string;
  city: string;
  discipline: DisciplineKey;
  description: string;
  timezone: string;
  skills: string[];
  proposalsCount: number;
  createdAt: string;
  milestones: ProjectMilestone[];
}

const INITIAL_PROJECTS: MarketplaceProject[] = [
  {
    id: "prj-erp-b2b",
    title: "Automatización de procesos ERP y portal de proveedores B2B",
    company: "Andina Industrial",
    city: "Bogotá",
    discipline: "ingenieria",
    description:
      "Buscamos especialista fullstack para integrar flujos de aprobación de facturas, conciliación automática y panel de seguimiento por hitos en Next.js y PostgreSQL.",
    timezone: "GMT-5 (Bogotá / Lima)",
    skills: ["Next.js", "TypeScript", "PostgreSQL", "Integraciones API"],
    proposalsCount: 4,
    createdAt: "Publicado hoy",
    milestones: [
      { id: "m1", title: "Modelo de datos y autenticación de proveedores", days: 7, amount: 700 },
      { id: "m2", title: "Flujo de carga y aprobación de facturas", days: 10, amount: 1100 },
      { id: "m3", title: "Conciliación automática y pruebas E2E", days: 7, amount: 1000 },
    ],
  },
  {
    id: "prj-design-sys",
    title: "Sistema de diseño y rediseño de banca empresarial móvil",
    company: "Kura Fintech",
    city: "Santiago",
    discipline: "diseno",
    description:
      "Necesitamos diseñador de producto senior para unificar componentes en Figma, auditar accesibilidad WCAG AA y validar el flujo de transferencias masivas.",
    timezone: "GMT-4 (La Paz / Santiago)",
    skills: ["Figma", "Design Systems", "Accesibilidad WCAG", "Prototipado"],
    proposalsCount: 3,
    createdAt: "Hace 5 horas",
    milestones: [
      { id: "m1", title: "Auditoría de flujos y tokens base en Figma", days: 5, amount: 850 },
      { id: "m2", title: "Librería de componentes y pantallas clave", days: 9, amount: 1350 },
      { id: "m3", title: "Pruebas con 6 tesoreros y entrega a ingeniería", days: 5, amount: 700 },
    ],
  },
  {
    id: "prj-ai-ops",
    title: "Agente interno de clasificación de órdenes y soporte logístico",
    company: "Rutas del Sur",
    city: "Montevideo",
    discipline: "datos",
    description:
      "Implementación de un sistema de extracción estructurada desde correos y PDFs de despacho con panel de supervisión humana y trazabilidad completa.",
    timezone: "GMT-3 (Buenos Aires / Montevideo)",
    skills: ["Python", "Agentes IA", "FastAPI", "Evaluación LLM"],
    proposalsCount: 2,
    createdAt: "Ayer",
    milestones: [
      { id: "m1", title: "Pipeline de extracción y validación de esquema", days: 6, amount: 1200 },
      { id: "m2", title: "Panel de revisión y métricas de precisión", days: 8, amount: 1600 },
    ],
  },
  {
    id: "prj-cloud-k8s",
    title: "Migración a infraestructura declarativa en AWS con Terraform",
    company: "SaludNorte",
    city: "Ciudad de México",
    discipline: "cloud",
    description:
      "Requerimos arquitecto cloud para eliminar configuración manual en producción, reducir gasto mensual en RDS/ECS y configurar entornos reproducibles.",
    timezone: "GMT-6 (Ciudad de México)",
    skills: ["AWS", "Terraform", "Docker", "Observabilidad"],
    proposalsCount: 5,
    createdAt: "Hace 2 días",
    milestones: [
      { id: "m1", title: "Auditoría de costos y arquitectura objetivo", days: 4, amount: 900 },
      { id: "m2", title: "Módulos Terraform y pipeline CI/CD", days: 8, amount: 1700 },
      { id: "m3", title: "Corte sin interrupción y documentación", days: 4, amount: 800 },
    ],
  },
];

// Almacenamiento en memoria del servidor Node.js (persiste mientras corre dev server)
const globalStore = globalThis as unknown as { __oficioProjects?: MarketplaceProject[] };
if (!globalStore.__oficioProjects) {
  globalStore.__oficioProjects = [...INITIAL_PROJECTS];
}

export function getAllProjects(): MarketplaceProject[] {
  return globalStore.__oficioProjects ?? INITIAL_PROJECTS;
}

export function addProject(project: MarketplaceProject): MarketplaceProject {
  if (!globalStore.__oficioProjects) {
    globalStore.__oficioProjects = [...INITIAL_PROJECTS];
  }
  globalStore.__oficioProjects = [project, ...globalStore.__oficioProjects];
  return project;
}
