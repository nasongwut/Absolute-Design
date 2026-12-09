import { NextResponse } from "next/server";
import { revalidateTag } from "next/cache";
import { PRODUCTS_TAG } from "@/lib/site/products";
import { actorOf, adminApi } from "@/lib/admin-api";
import { hasPerm } from "@/lib/admin-auth";
import { audit, fieldsOf } from "@/lib/audit";
import { prisma } from "@/lib/prisma";
import { parseProductInput } from "@/lib/products";
import { toProduct } from "@/lib/repo/catalog";
import { CC_SKIPPED, checkLink, ensureCcForWebProduct, type EnsureCcResult } from "@/lib/stock-link";

const bad = (message: string, status = 400) =>
  NextResponse.json({ message }, { status });

type Ctx = { params: Promise<{ id: string }> };

// ผู้ไม่มีสิทธิ์ดูระบบควบคุมบริษัท ไม่เห็น Part No. / สถานะเผยแพร่ (A-N5)
const LINK_BLOCKED_GENERIC =
  "สินค้านี้ผูกกับระบบควบคุมบริษัทและยังเปิดขายไม่ได้ — ติดต่อผู้มีสิทธิ์ระบบควบคุมบริษัท";

export async function PATCH(req: Request, { params }: Ctx) {
  const auth = await adminApi("products", "edit");
  if (auth.denied) return auth.denied;
  const { id } = await params;
  const product = await prisma.product.findUnique({ where: { id } });
  if (!product) return bad("ไม่พบสินค้า", 404);

  const body = await req.json().catch(() => null);
  if (!body || typeof body !== "object") return bad("ข้อมูลไม่ถูกต้อง");

  // ส่งมาเฉพาะบางฟิลด์ได้ (เช่น { isActive: false }) ที่เหลือใช้ค่าเดิม
  const parsed = parseProductInput({ ...toProduct(product), ...body });
  if (!parsed.ok) return bad(parsed.message);
  const input = parsed.data;
  if (await prisma.product.findFirst({ where: { sku: input.sku, id: { not: id } } }))
    return bad("รหัสสินค้า (SKU) นี้ถูกใช้แล้ว");
  if (input.categoryId && !(await prisma.category.findUnique({ where: { id: input.categoryId } })))
    return bad("ไม่พบกลุ่มสินค้าที่เลือก");

  if (await prisma.product.findFirst({ where: { slug: input.slug, id: { not: id } } }))

    return bad("ลิงก์ (slug) นี้ถูกใช้แล้ว กรุณาตั้งใหม่");

  // เปลี่ยน/ยกเลิกการผูก Part No. ต้องดูระบบควบคุมบริษัทได้ (คงค่าเดิมได้เสมอ)
  const canViewControl = hasPerm(auth.admin, "control", "view");
  if (input.ccProductId !== product.ccProductId && !canViewControl)
    return bad("ไม่มีสิทธิ์ดูระบบควบคุมบริษัท จึงเปลี่ยน Part No. ที่ผูกไว้ไม่ได้", 403);

  // ผูก Part No. → สต็อกมาจากระบบควบคุมบริษัท (ไม่ใช้ค่าที่กรอก)
  if (input.ccProductId) {
    const link = await checkLink(input.ccProductId, input.isActive);
    if ("error" in link) return bad(canViewControl ? link.error : LINK_BLOCKED_GENERIC);
    if (await prisma.product.findFirst({ where: { ccProductId: input.ccProductId, id: { not: id } } }))
      return bad("Part No. นี้ผูกกับสินค้าอื่นบนเว็บแล้ว");
    input.stock = link.stock;
  }

  let updated = await prisma.product.update({ where: { id }, data: input });
  let cc: EnsureCcResult = "none";
  if (!updated.ccProductId) {
    // ข้อมูลชุดเดียวกัน: ทุกสินค้าบนเว็บมี Part No. (เฉพาะผู้มีสิทธิ์เพิ่ม/แก้ไขระบบควบคุมบริษัท)
    cc = await ensureCcForWebProduct(id, {
      create: hasPerm(auth.admin, "control", "create"),
      edit: hasPerm(auth.admin, "control", "edit"),
    });
    updated = (await prisma.product.findUnique({ where: { id } })) ?? updated;
  }
  await audit("product.update", {
    actor: actorOf(auth.admin),
    target: id,
    detail: { sku: updated.sku, fields: fieldsOf(body), ...(cc !== "none" ? { cc } : {}) },
  });
  revalidateTag(PRODUCTS_TAG, { expire: 0 }); // หน้าเว็บ /products อัปเดตทันที
  return NextResponse.json({ ...toProduct(updated), ...(cc === "skipped" ? { message: CC_SKIPPED } : {}) });
}

// คำสั่งซื้อเดิมที่มีสินค้านี้ยังอยู่ครบ (เก็บชื่อและราคาไว้ในรายการสั่งซื้อแล้ว)
export async function DELETE(_req: Request, { params }: Ctx) {
  const auth = await adminApi("products", "delete");
  if (auth.denied) return auth.denied;
  const { id } = await params;
  // ลบจากเว็บ = Part No. ยังอยู่ในระบบควบคุมบริษัท แต่เปลี่ยนเป็น "เผยแพร่ไม่ได้" (ไม่สร้างกลับมาเอง)
  // การแก้ Part No. เป็นการเขียนระบบควบคุมบริษัท → ทำเฉพาะผู้มี "ระบบควบคุมบริษัท > แก้ไข" (A-N5)
  // ไม่มีสิทธิ์ = ลบสินค้าบนเว็บได้ แต่ไม่แตะ Part No. (บันทึกใน audit ว่าข้ามไป)
  const linked = await prisma.product.findUnique({ where: { id }, select: { ccProductId: true, sku: true, name: true } });
  const canEditControl = hasPerm(auth.admin, "control", "edit");
  // สินค้าที่ผูก Part No. ลบได้เฉพาะผู้มีสิทธิ์แก้ระบบควบคุมบริษัท (ไม่งั้น Part No. ยัง "เผยแพร่ได้" แล้วถูกสร้างกลับมาเอง)
  if (linked?.ccProductId && !canEditControl)
    return bad("สินค้านี้ผูกกับระบบควบคุมบริษัท — ต้องมีสิทธิ์ \"ระบบควบคุมบริษัท › แก้ไข\" จึงลบได้ (หรือให้ผู้มีสิทธิ์ตั้ง Part No. เป็นเผยแพร่ไม่ได้)", 403);
  let ccUnpublished = false;
  if (linked?.ccProductId && canEditControl) {
    await prisma.ccProduct.updateMany({ where: { id: linked.ccProductId }, data: { publishable: false } });
    ccUnpublished = true;
  }
  const r = await prisma.product.deleteMany({ where: { id } });
  if (r.count === 0) return bad("ไม่พบสินค้า", 404);
  await audit("product.delete", {
    actor: actorOf(auth.admin),
    target: id,
    detail: {
      sku: linked?.sku,
      name: linked?.name,
      ccProductId: linked?.ccProductId ?? null,
      ...(linked?.ccProductId ? { ccUnpublished, ...(ccUnpublished ? {} : { ccSkippedReason: "no control:edit" }) } : {}),
    },
  });
  revalidateTag(PRODUCTS_TAG, { expire: 0 }); // หน้าเว็บ /products อัปเดตทันที
  return NextResponse.json({ ok: true });
}
