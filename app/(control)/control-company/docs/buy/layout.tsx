import DocsShell from "@/components/control/docs/DocsShell";
import { buyNav } from "../nav";

export default function Layout({ children }: { children: React.ReactNode }) {
  return <DocsShell title="เอกสารซื้อ" nav={buyNav}>{children}</DocsShell>;
}
