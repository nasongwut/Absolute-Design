// แสดงระหว่างโหลดหน้าในระบบหลังบ้าน (Sidebar ยังแสดงอยู่)
export default function AdminLoading() {
  return (
    <main className="min-h-dvh" aria-busy="true">
      <div className="mx-auto max-w-6xl px-5 pb-16 pt-8 md:px-8 md:pt-10">
        <div className="h-9 w-48 animate-pulse rounded-md bg-[#dfe5e9]" />
        <div className="mt-3 h-5 w-72 animate-pulse rounded-md bg-[#e6ebee]" />
        <div className="mt-8 h-32 animate-pulse rounded-lg bg-[#e6ebee]" />
        <p className="sr-only">กำลังโหลด...</p>
      </div>
    </main>
  );
}
