import { NextResponse } from "next/server";
import { revalidateTag } from "next/cache";
import { PRODUCTS_TAG } from "@/lib/site/products";
import { actorOf, adminApi } from "@/lib/admin-api";
import { audit } from "@/lib/audit";
import { hasPerm } from "@/lib/admin-auth";
import { prisma } from "@/lib/prisma";
import { parseProductInput } from "@/lib/products";
import { toProduct } from "@/lib/repo/catalog";
import { CC_SKIPPED, checkLink, ensureCcForWebProduct, type EnsureCcResult } from "@/lib/stock-link";

const bad = (message: string, status = 400) =>
  NextResponse.json({ message }, { status });

export async function GET() {
  const auth = await adminApi("products", "view");
  if (auth.denied) return auth.denied;
  const products = await prisma.product.findMany({ orderBy: { createdAt: "desc" } });
  return NextResponse.json(products.map(toProduct));
}

export async function POST(req: Request) {
  const auth = await adminApi("products", "create");
  if (auth.denied) return auth.denied;
  const body = await req.json().catch(() => null);
  if (!body || typeof body !== "object") return bad("ข้อมูลไม่ถูกต้อง");

  const parsed = parseProductInput(body);
  if (!parsed.ok) return bad(parsed.message);
  const input = parsed.data;
  if (await prisma.product.findUnique({ where: { sku: input.sku } }))
    return bad("รหัสสินค้า (SKU) นี้ถูกใช้แล้ว");
  if (input.categoryId && !(await prisma.category.findUnique({ where: { id: input.categoryId } })))
    return bad("ไม่พบกลุ่มสินค้าที่เลือก");

  if (await prisma.product.findFirst({ where: { slug: input.slug } }))

    return bad("ลิงก์ (slug) นี้ถูกใช้แล้ว กรุณาตั้งใหม่");

  // ผูก Part No. → สต็อกมาจากระบบควบคุมบริษัท (ไม่ใช้ค่าที่กรอก)
  // การเลือก Part No. เองต้องดูระบบควบคุมบริษัทได้ (ไม่เช่นนั้นเดา id เพื่ออ่านสต็อกภายในได้)
  if (input.ccProductId) {
    if (!hasPerm(auth.admin, "control", "view")) return bad("ไม่มีสิทธิ์ดูระบบควบคุมบริษัท จึงเลือก Part No. ไม่ได้", 403);
    const link = await checkLink(input.ccProductId, input.isActive);
    if ("error" in link) return bad(link.error);
    if (await prisma.product.findFirst({ where: { ccProductId: input.ccProductId, id: { not: "" } } }))
      return bad("Part No. นี้ผูกกับสินค้าอื่นบนเว็บแล้ว");
    input.stock = link.stock;
  }

  let product = await prisma.product.create({ data: input });
  let cc: EnsureCcResult = "none";
  if (!product.ccProductId) {
    // ข้อมูลชุดเดียวกัน: ไม่ได้เลือก Part No. → ผูกกับ Part No. ที่ตรงกับ SKU หรือสร้างใหม่ในระบบควบคุมบริษัท
    // (ทำเฉพาะผู้ที่มีสิทธิ์เพิ่ม/แก้ไขระบบควบคุมบริษัท — ไม่มีสิทธิ์ก็บันทึกสินค้าได้ แต่ยังไม่ผูก Part No.)
    cc = await ensureCcForWebProduct(product.id, {
      create: hasPerm(auth.admin, "control", "create"),
      edit: hasPerm(auth.admin, "control", "edit"),
    });
    product = (await prisma.product.findUnique({ where: { id: product.id } })) ?? product;
  }
  await audit("product.create", {
    actor: actorOf(auth.admin),
    target: product.id,
    detail: { sku: product.sku, ...(cc !== "none" ? { cc } : {}) },
  });
  revalidateTag(PRODUCTS_TAG, { expire: 0 }); // หน้าเว็บ /products อัปเดตทันที
  return NextResponse.json(
    { ...toProduct(product), ...(cc === "skipped" ? { message: CC_SKIPPED } : {}) },
    { status: 201 }
  );
}
