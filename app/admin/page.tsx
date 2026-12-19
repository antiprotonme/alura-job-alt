import { PanelGuardClient } from "../../components/PanelGuardClient";
export const dynamic = "force-dynamic";
export default function AdminPage() {
  return <PanelGuardClient expected="admin" />;
}
