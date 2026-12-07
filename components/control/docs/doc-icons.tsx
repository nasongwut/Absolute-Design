// ไอคอนเมนูย่อยในหมวดเอกสาร
const P = (d: string) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.5} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
    <path d={d} />
  </svg>
);

export const DI = {
  billing: P("M5 3h14v18H5zM8 7h8M8 11h8M8 15h5M3 6v15h13"),
  doc: P("M14 3H5v18h14V8zM14 3v5h5M8 12h8M8 16h5"),
  receipt: P("M5 3h14v18l-3-2-4 2-4-2-3 2zM8 8h8M8 12l2 2 4-4"),
  cash: P("M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM15 8h-4a2.5 2.5 0 0 0 0 5h2a2.5 2.5 0 0 1 0 5H9m3-13v15"),
  minus: P("M14 3H5v18h14V8zM14 3v5h5M9 14h6"),
  plus: P("M14 3H5v18h14V8zM14 3v5h5M9 14h6M12 11v6"),
  home: P("M3 11l9-7 9 7M5 10v10h14V10M10 20v-6h4v6"),
  cart: P("M2 3h3l3 12h11l3-9H6M9 18h10"),
  box: P("M3 7l9-4 9 4v10l-9 4-9-4zM3 7l9 4 9-4M12 11v10"),
  expense: P("M5 3h14v19l-3-2-4 2-4-2-3 2V3ZM8 7h8M8 11h8M8 15h5"),
  percent: P("M5 3h14v18H5zM9 15l6-6M9.5 9.5h0M14.5 14.5h0"),
  card: P("M3 6h18v12H3zM3 10h18M7 15h4"),
  book: P("M5 4h14v16H5zM8 4v16M11 8h5M11 12h5M11 16h3"),
  grid: P("M3 4h18v16H3zM3 10h18M3 15h18M9 4v16M15 4v16"),
  check: P("M6 3h12v18H6zM9 8h6M9 12l2 2 4-4"),
  report: P("M5 3h14v18H5zM9 17v-4M12 17v-7M15 17v-2"),
  vat: P("M5 3h14v18H5zM9 15l6-6M9.5 9.5h0M14.5 14.5h0"),
};
