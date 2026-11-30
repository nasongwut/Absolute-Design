import { Suspense } from "react";
import { notFound } from "next/navigation";
import PageEditor from "@/components/admin/PageEditor";
import { PAGE_KEYS, isPageKey } from "@/lib/cms/pages";

export function generateStaticParams() {
  return PAGE_KEYS.map((key) => ({ key }));
}

export const metadata = { title: "แก้ไขเนื้อหาเว็บไซต์" };

type Props = PageProps<"/ab-admin/website/[key]">;

// อ่าน params ภายใน <Suspense> (cacheComponents ไม่ยอมให้ await params นอก Suspense ในบางกรณี)
async function Editor({ params }: { params: Props["params"] }) {
  const { key } = await params;
  if (!isPageKey(key)) notFound();
  return <PageEditor pageKey={key} />;
}

export default function WebsitePageEditor({ params }: Props) {
  return (
    <Suspense fallback={<p className="p-6 text-sm text-slate-500">กำลังโหลด…</p>}>
      <Editor params={params} />
    </Suspense>
  );
}
