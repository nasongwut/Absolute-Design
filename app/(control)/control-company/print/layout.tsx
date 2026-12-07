import PrintButton from "./PrintButton";

export default function PrintLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="print-page">
      <div className="no-print print-bar"><PrintButton /></div>
      <div className="sheet">{children}</div>
    </div>
  );
}
