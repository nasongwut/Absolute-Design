import DocsShell from "@/components/control/docs/DocsShell";
import { salesNav } from "../nav";

export default function Layout({ children }: { children: React.ReactNode }) {
  return <DocsShell title="เอกสารขาย" nav={salesNav}>{children}</DocsShell>;
}
