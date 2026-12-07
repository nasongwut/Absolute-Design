import DocsShell from "@/components/control/docs/DocsShell";
import { expensesNav } from "../nav";

export default function Layout({ children }: { children: React.ReactNode }) {
  return <DocsShell title="ค่าใช้จ่าย" nav={expensesNav}>{children}</DocsShell>;
}
