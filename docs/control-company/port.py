#!/usr/bin/env python3
"""Copy files from Absolute-Design-control into this project with the porting rules
of docs/control-company/PLAN.md.

usage (from the project root):
  python3 docs/control-company/port.py <src path relative to control/src> <dest path relative to project root> [...pairs]
  python3 docs/control-company/port.py --check <file...>     # show what would change
Source root: $CONTROL_SRC or ~/mnt/Absolute-Design-control/src (device VM) or the Desktop path on macOS.
"""
import os, re, sys, pathlib

CANDIDATES = [os.environ.get("CONTROL_SRC", ""), os.path.expanduser("~/mnt/Absolute-Design-control/src"),
              "/Users/songwutnakorncupta/Desktop/Absolute-Design-control/src"]
SRC = next((pathlib.Path(p) for p in CANDIDATES if p and pathlib.Path(p).is_dir()), None)

ROUTES = "overview|customers|quotations|register|services|jobs|inventory|docs|print"
MODELS = ["QuotationItem", "Quotation", "ServiceReport", "DocumentItem", "Document", "JournalEntry",
          "JournalLine", "Customer", "Supplier", "Product", "Job", "File", "User"]

def transform(text: str) -> str:
    # imports
    rules = [
        (r'from "@prisma/client"', 'from "@/lib/control/db"'),
        (r'from "@/lib/prisma"', 'from "@/lib/control/db"'),
        (r'from "@/lib/actions/', 'from "@/lib/control/actions/'),
        (r'from "@/lib/(queries|forms|session|graph|util)"', r'from "@/lib/control/\1"'),
        (r'from "@/components/(?!control/)', 'from "@/components/control/'),
        (r'from "@/app/\(app\)/print/', 'from "@/app/(control)/control-company/print/'),
        (r'from "@/app/\(app\)/', 'from "@/app/(control)/control-company/(main)/'),
        (r'from "@/app/print/', 'from "@/app/(control)/control-company/print/'),
        # route strings: "/overview" `/docs/${x}` '/customers'
        (r'(["\'`])/(' + ROUTES + r')(?=[/"\'`?#$]|\b)', r'\1/control-company/\2'),
        (r'(["\'`])/api/(export|files|customers)\b', r'\1/api/control-company/\2'),
        (r'(["\'`])/logo\.jpg', r'\1/site/control/logo.jpg'),
        (r'redirect\((["\'`])/(?!control-company|admin-login)', r'redirect(\1/control-company/'),
    ]
    for a, b in rules:
        text = re.sub(a, b, text)
    # Prisma input types: Prisma.CustomerWhereInput -> Prisma.CcCustomerWhereInput
    text = re.sub(r'\bPrisma\.(' + "|".join(MODELS) + r')(?=[A-Z])', r'Prisma.Cc\1', text)
    # server actions: every exported function checks the admin session + "control" permission itself
    # (the source relied on next-auth middleware; here proxy.ts only checks that a cookie exists)
    if re.match(r'\s*(//[^\n]*\n\s*)*["\']use server["\']', text):
        def guard(m):
            name = m.group(1)
            level = "view" if re.match(r"(get|list|load|find|search|summary)", name, re.I) else "edit"
            return m.group(0) + f'\n  await requireControl("{level}");'
        text, n = re.subn(r'export async function (\w+)\([^)]*\)[^{]*\{', guard, text)
        if n and "requireControl" not in text.split("export", 1)[0]:
            text = re.sub(r'(["\']use server["\'];?\n)', r'\1import { requireControl } from "@/lib/control/session";\n', text, count=1)
    # API route handlers: same check
    if re.search(r'export async function (GET|POST|PUT|PATCH|DELETE)\(', text):
        def api_guard(m):
            level = "view" if m.group(1) == "GET" else "edit"
            return m.group(0) + f'\n  const denied = await controlApiDenied("{level}");\n  if (denied) return denied;'
        text = re.sub(r'export async function (GET|POST|PUT|PATCH|DELETE)\([^)]*\)[^{]*\{', api_guard, text)
        text = 'import { controlApiDenied } from "@/lib/control/session";\n' + text
    # Next 16 cacheComponents: route segment config "dynamic" is not allowed (build error)
    text = re.sub(r'\nexport const dynamic = [^;]+;\n', '\n', text)
    # Next 16 cacheComponents: async pages read the database per request
    if re.search(r'export default async function \w+\(', text) and "await connection()" not in text:
        text = re.sub(r'(export default async function \w+\([^)]*\)[^{]*\{)',
                      r'\1\n  await connection(); // อ่านข้อมูลจริงทุกครั้ง (Next 16 cacheComponents)', text, count=1)
        if 'from "next/server"' not in text:
            text = 'import { connection } from "next/server";\n' + text
        # permission check in the page itself (layout + page render in parallel → layout-only check leaks data)
        text = text.replace("await connection(); // อ่านข้อมูลจริงทุกครั้ง (Next 16 cacheComponents)",
            "await connection(); // อ่านข้อมูลจริงทุกครั้ง (Next 16 cacheComponents)\n  if (!(await canViewControl())) return null; // ไม่มีสิทธิ์ → ไม่ดึงข้อมูล", 1)
        text = 'import { canViewControl } from "@/lib/control/session";\n' + text
    # React 19 lint: "mounted" flag via setState in an effect → useSyncExternalStore
    if "const [mounted, setMounted] = useState(false);" in text:
        text = text.replace("const [mounted, setMounted] = useState(false);\n  useEffect(() => setMounted(true), []);",
                            "const mounted = useSyncExternalStore(() => () => {}, () => true, () => false);")
    # <a href="/api/..."> downloads: document the lint exception (Link is for pages only)
    text = re.sub(r'(\n(\s*))(<a [^>]*href=(?:"|\{`)/api/control-company/)',
                  r'\1{/* eslint-disable-next-line @next/next/no-html-link-for-pages -- ดาวน์โหลดไฟล์จาก API ไม่ใช่หน้าเว็บ */}\1\3', text)
    return text

def main(argv):
    if not SRC:
        sys.exit("source folder not found (set CONTROL_SRC)")
    if argv and argv[0] == "--check":
        for f in argv[1:]:
            t = (SRC / f).read_text(); n = transform(t)
            print(f"{f}: {'changes' if n != t else 'no change'}")
        return
    if len(argv) % 2:
        sys.exit("pairs of <src> <dest> expected")
    for s, d in zip(argv[::2], argv[1::2]):
        dest = pathlib.Path(d); dest.parent.mkdir(parents=True, exist_ok=True)
        dest.write_text(transform((SRC / s).read_text()))
        print(f"{s} -> {d}")

if __name__ == "__main__":
    main(sys.argv[1:])
