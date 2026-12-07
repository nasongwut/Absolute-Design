"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";

export type DocsNavItem =
  | { type: "link"; href: string; label: string; icon: React.ReactNode; sub?: boolean }
  | { type: "group"; label: string; icon: React.ReactNode; open?: boolean; children?: DocsNavItem[] }
  | { type: "hr" }
  | { type: "hint"; text: string };

function NavItems({ items, path }: { items: DocsNavItem[]; path: string }) {
  return (
    <>
      {items.map((it, i) => {
        if (it.type === "hr") return <hr key={i} />;
        if (it.type === "hint") return <div key={i} className="hint">{it.text}</div>;
        if (it.type === "group") return <Group key={i} item={it} path={path} />;
        return (
          <Link key={it.href} href={it.href} className={`${it.sub ? "sub" : ""} ${path === it.href ? "on" : ""}`}>
            {it.icon}
            <span>{it.label}</span>
          </Link>
        );
      })}
    </>
  );
}

function Group({ item, path }: { item: Extract<DocsNavItem, { type: "group" }>; path: string }) {
  const [open, setOpen] = useState(!!item.open);
  return (
    <>
      <div className="grp" onClick={() => setOpen(!open)}>
        <span style={{ fontSize: 10, width: 8 }}>{open ? "▼" : "▶"}</span>
        {item.icon}
        <span>{item.label}</span>
      </div>
      {open && item.children && <NavItems items={item.children} path={path} />}
    </>
  );
}

export default function DocsShell({ title, nav, children }: { title: string; nav: DocsNavItem[]; children: React.ReactNode }) {
  const path = usePathname();
  const [collapsed, setCollapsed] = useState(false);
  return (
    <div className={`docs ${collapsed ? "collapsed" : ""}`}>
      <aside className="docs-side">
        <button className="docs-collapse" onClick={() => setCollapsed(!collapsed)} aria-label="ย่อ/ขยายเมนู">
          {collapsed ? "›" : "‹"}
        </button>
        <h2>{title}</h2>
        <nav className="docs-nav">
          <NavItems items={nav} path={path} />
        </nav>
      </aside>
      <div className="docs-body">
        <div className="notice">สำเนาจาก FlowAccount · 25 พ.ย. 2026 · ยังไม่ซิงก์สด · เอกสารใหม่บันทึกใน Company Control</div>
        {children}
      </div>
    </div>
  );
}
