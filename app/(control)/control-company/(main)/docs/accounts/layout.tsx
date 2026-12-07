import DocsShell from "@/components/control/docs/DocsShell";
import { accountsNav } from "../nav";

export default function Layout({ children }: { children: React.ReactNode }) {
  return <DocsShell title="บริหารบัญชี" nav={accountsNav}>{children}</DocsShell>;
}
