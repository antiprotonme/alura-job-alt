export type DisciplineKey =
  | "all"
  | "ingenieria"
  | "diseno"
  | "datos"
  | "cloud"
  | "marca"
  | "crecimiento";

export interface DisciplineItem {
  key: DisciplineKey;
  label: string;
  rate: string;
  count: string;
  start: string;
}

export interface SpecialistProfile {
  id: string;
  name: string;
  role: string;
  shortRole: string;
  city: string;
  timezone: string;
  discipline: DisciplineKey;
  rate: string;
  deliveries: string;
  verifiedLabel: string;
  summary: string;
  bio: string;
  stack: string[];
  sampleMilestone: string;
  keywords: string;
  image: string;
  alt: string;
  variant: "featured" | "vertical" | "wide";
}

export interface ProcessStep {
  step: number;
  numberLabel: string;
  title: string;
  description: string;
  previewStatus: string;
  previewTitle: string;
  previewDesc: string;
}

export interface CaseStudy {
  id: string;
  origin: string;
  title: string;
  description: string;
  milestonesCount: string;
  duration: string;
  budget: string;
  image: string;
  alt: string;
  layout: "standard" | "reverse" | "cutout";
  milestones: { label: string; amount: string }[];
}

export const DISCIPLINES: DisciplineItem[] = [
  { key: "all", label: "Todas las disciplinas", rate: "$62 USD/h", count: "142 especialistas", start: "3 días hábiles" },
  { key: "ingenieria", label: "Ingeniería Fullstack", rate: "$65 USD/h", count: "48 especialistas", start: "2 días hábiles" },
  { key: "diseno", label: "Diseño de Producto", rate: "$56 USD/h", count: "31 especialistas", start: "3 días hábiles" },
  { key: "datos", label: "Datos e IA", rate: "$72 USD/h", count: "22 especialistas", start: "4 días hábiles" },
  { key: "cloud", label: "Arquitectura Cloud", rate: "$68 USD/h", count: "19 especialistas", start: "3 días hábiles" },
  { key: "marca", label: "Identidad y Marca", rate: "$52 USD/h", count: "12 especialistas", start: "3 días hábiles" },
  { key: "crecimiento", label: "Crecimiento B2B", rate: "$58 USD/h", count: "10 especialistas", start: "2 días hábiles" },
];

export const SPECIALISTS: SpecialistProfile[] = [
  {
    id: "camila",
    name: "Camila Morales",
    role: "Ingeniera Fullstack Senior",
    shortRole: "Ingeniera Fullstack Senior en Next.js y pagos",
    city: "Ciudad de México",
    timezone: "Ciudad de México (GMT-6)",
    discipline: "ingenieria",
    rate: "$65 USD/h",
    deliveries: "14 entregas",
    verifiedLabel: "Verificación aprobada",
    summary:
      "9 años construyendo plataformas SaaS B2B y flujos de facturación electrónica en México y Colombia. Disponible desde el lunes para sprints por hitos.",
    bio: "Especialista en Next.js, TypeScript, Node.js e integraciones de pasarelas de pago en Latinoamérica. Ha liderado 14 entregas por hitos con 100% de aprobación en primer ciclo.",
    stack: ["Next.js", "TypeScript", "PostgreSQL", "Stripe / Mercado Pago", "Testing E2E"],
    sampleMilestone: "MVP de plataforma B2B con autenticación y pagos: $2,600 USD (2 semanas)",
    keywords: "camila morales ingeniera fullstack next.js react node.js typescript ciudad de mexico pagos",
    image: "/images/talento-camila-morales.webp",
    alt: "Retrato recortado de Camila Morales sonriendo, ingeniera fullstack senior en Ciudad de México",
    variant: "featured",
  },
  {
    id: "mateo",
    name: "Mateo Roldán",
    role: "Diseño de Producto y Sistemas UI",
    shortRole: "Diseño de Producto y Sistemas UI",
    city: "Buenos Aires",
    timezone: "Buenos Aires (GMT-3)",
    discipline: "diseno",
    rate: "$55 USD/h",
    deliveries: "11 entregas",
    verifiedLabel: "Verificado",
    summary: "Especializado en aplicaciones financieras y dashboards operativos complejos.",
    bio: "Diseña flujos financieros, sistemas de componentes en Figma y prototipos validados con usuarios reales para startups de toda la región.",
    stack: ["Figma", "Design Systems", "UX Research", "Prototipado", "Accesibilidad WCAG"],
    sampleMilestone: "Rediseño de onboarding y librería de componentes: $1,800 USD (10 días)",
    keywords: "mateo roldan diseno producto ux ui figma sistemas design buenos aires",
    image: "/images/talento-mateo-roldan.webp",
    alt: "Retrato recortado de Mateo Roldán sonriendo, diseñador de producto en Buenos Aires",
    variant: "vertical",
  },
  {
    id: "sofia",
    name: "Sofía Vera",
    role: "Ingeniería de Datos y Sistemas IA",
    shortRole: "Ingeniería de Datos y Sistemas IA",
    city: "Montevideo",
    timezone: "Montevideo (GMT-3)",
    discipline: "datos",
    rate: "$72 USD/h",
    deliveries: "9 entregas",
    verifiedLabel: "Verificada",
    summary: "Automatización de pipelines, modelos predictivos y agentes internos en producción.",
    bio: "Construye automatizaciones con agentes de IA, pipelines de datos limpios y modelos productivos auditables para equipos de operaciones y finanzas.",
    stack: ["Python", "LLMs y Agentes", "BigQuery", "dbt", "FastAPI"],
    sampleMilestone: "Flujo automatizado de clasificación y conciliación: $2,900 USD (2 semanas)",
    keywords: "sofia vera datos ia python automatizacion agentes llm montevideo",
    image: "/images/talento-sofia-vera.webp",
    alt: "Retrato recortado de Sofía Vera sonriendo con una tableta, especialista en datos e IA en Montevideo",
    variant: "vertical",
  },
  {
    id: "diego",
    name: "Diego Salvatierra",
    role: "Arquitectura Cloud y Kubernetes",
    shortRole: "Arquitectura Cloud, AWS y Kubernetes",
    city: "Lima",
    timezone: "Lima (GMT-5)",
    discipline: "cloud",
    rate: "$68 USD/h",
    deliveries: "16 proyectos entregados",
    verifiedLabel: "Verificación técnica aprobada",
    summary:
      "Auditorías de infraestructura, reducción de costos en nube y despliegues de alta disponibilidad para equipos en crecimiento.",
    bio: "Optimiza infraestructura en AWS y GCP, implementa CI/CD reproducible y reduce costos de nube sin interrumpir operaciones críticas.",
    stack: ["AWS", "Terraform", "Kubernetes", "Observabilidad", "Seguridad Cloud"],
    sampleMilestone: "Auditoría de costos AWS y automatización con Terraform: $2,100 USD (10 días)",
    keywords: "diego salvatierra arquitectura cloud aws kubernetes devops seguridad lima",
    image: "/images/talento-diego-salvatierra.webp",
    alt: "Retrato recortado de Diego Salvatierra sonriendo, arquitecto cloud en Lima",
    variant: "wide",
  },
];

export const PROCESS_STEPS: ProcessStep[] = [
  {
    step: 1,
    numberLabel: "01",
    title: "Divides el alcance en hitos medibles",
    description:
      "Describes el objetivo, el plazo deseado y los entregables esperados. Si lo prefieres, nuestro asistente de alcance te sugiere una división por hitos lista para ajustar.",
    previewStatus: "Estado del paso 01",
    previewTitle: "Alcance dividido en entregables verificables",
    previewDesc:
      "Ejemplo: Hito 1 (Arquitectura y prototipo, $1,200 USD), Hito 2 (Desarrollo núcleo, $2,400 USD), Hito 3 (Pruebas y despliegue, $900 USD).",
  },
  {
    step: 2,
    numberLabel: "02",
    title: "Recibes hasta 5 propuestas prefiltradas en 48 horas",
    description:
      "En lugar de revisar decenas de mensajes genéricos, comparas solo a especialistas con prueba técnica vigente, experiencia afín y disponibilidad real.",
    previewStatus: "Estado del paso 02",
    previewTitle: "Comparativa clara de hasta 5 propuestas",
    previewDesc:
      "Cada propuesta incluye plan por hitos, disponibilidad semanal exacta, prueba técnica aprobada y tarifa total sin cargos sorpresa.",
  },
  {
    step: 3,
    numberLabel: "03",
    title: "Liberas el pago al aprobar cada entregable",
    description:
      "Depositas el monto del hito activo en custodia antes de iniciar. Cuando revisas y apruebas la entrega, los fondos se transfieren al especialista en menos de 24 horas.",
    previewStatus: "Estado del paso 03",
    previewTitle: "Fondos en custodia liberados tras tu visto bueno",
    previewDesc:
      "Al aprobar el entregable en la plataforma, el especialista recibe su pago en menos de 24 horas y se genera tu comprobante consolidado.",
  },
];

export const CASE_STUDIES: CaseStudy[] = [
  {
    id: "case1",
    origin: "Fintech en Santiago",
    title: "Rediseño completo de onboarding bancario móvil",
    description:
      "Un diseñador de producto y una ingeniera frontend redujeron el abandono en el registro de nuevas cuentas empresariales mediante un flujo de validación en tres pasos.",
    milestonesCount: "4 hitos",
    duration: "6 semanas",
    budget: "$6,800 USD",
    image: "/images/caso-fintech-santiago.webp",
    alt: "Dos especialistas revisando un prototipo móvil de onboarding bancario sobre escritorio de madera clara",
    layout: "standard",
    milestones: [
      { label: "Hito 1: Auditoría de fricción y arquitectura de flujo", amount: "$1,400 USD" },
      { label: "Hito 2: Prototipo interactivo y pruebas con 8 usuarios", amount: "$1,800 USD" },
      { label: "Hito 3: Implementación de pantallas y validación KYC", amount: "$2,400 USD" },
      { label: "Hito 4: QA en dispositivos y entrega de documentación", amount: "$1,200 USD" },
    ],
  },
  {
    id: "case2",
    origin: "Operador logístico en Lima",
    title: "Portal de seguimiento de flotas y despacho en tiempo real",
    description:
      "Sustitución de hojas de cálculo diarias por una aplicación web conectada a GPS con alertas automáticas de desvío y reportes para clientes corporativos.",
    milestonesCount: "3 hitos",
    duration: "5 semanas",
    budget: "$5,200 USD",
    image: "/images/caso-logistica-lima.webp",
    alt: "Monitor en oficina contemporánea mostrando un tablero de rutas logísticas en vivo",
    layout: "reverse",
    milestones: [
      { label: "Hito 1: Ingesta de telemetría y base de datos geoespacial", amount: "$1,800 USD" },
      { label: "Hito 2: Tablero de rutas y alertas de despacho", amount: "$2,200 USD" },
      { label: "Hito 3: Permisos por cliente y despliegue en AWS", amount: "$1,200 USD" },
    ],
  },
  {
    id: "case3",
    origin: "Clínica digital en Guadalajara",
    title: "Motor de agenda médica y recordatorios automatizados",
    description:
      "Integración de calendario multi-especialista con confirmaciones automáticas por mensajería y reprogramación sin intervención manual de recepción.",
    milestonesCount: "3 hitos",
    duration: "4 semanas",
    budget: "$4,500 USD",
    image: "/images/caso-salud-guadalajara.webp",
    alt: "Fundadora de clínica digital en Guadalajara sonriendo con una tableta",
    layout: "cutout",
    milestones: [
      { label: "Hito 1: Modelo de disponibilidad y reglas de consultorio", amount: "$1,500 USD" },
      { label: "Hito 2: Portal de pacientes y envío de recordatorios", amount: "$1,900 USD" },
      { label: "Hito 3: Migración de historial y capacitación al equipo", amount: "$1,100 USD" },
    ],
  },
];
