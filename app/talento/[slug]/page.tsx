import { PublicSpecialistProfileClient } from "../../../components/PublicSpecialistProfileClient";

export const dynamic = "force-dynamic";

export default function TalentoSlugPage({ params }: { params: { slug: string } }) {
  return <PublicSpecialistProfileClient slug={params.slug} />;
}
