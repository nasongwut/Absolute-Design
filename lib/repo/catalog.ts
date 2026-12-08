import type {
  Category as DbCategory,
  Content as DbContent,
  ContentCategory as DbContentCategory,
  Product as DbProduct,
  Service as DbService,
  ServiceGroup as DbServiceGroup,
} from "@/generated/prisma/client";
import type { CategoryWithCount, Product } from "@/lib/products";
import type { Service, ServiceGroupWithCount } from "@/lib/services";
import type { Content, ContentCategoryWithCount } from "@/lib/contents";

// แปลงแถวจากฐานข้อมูลเป็นรูปแบบที่หน้าเว็บใช้ (Decimal → number, Date → ISO string)

export const toProduct = (p: DbProduct): Product => ({
  id: p.id,
  sku: p.sku,
  slug: p.slug,
  name: p.name,
  nameEn: p.nameEn,
  description: p.description,
  descriptionEn: p.descriptionEn,
  price: Number(p.price),
  stock: p.stock,
  lowStockAt: p.lowStockAt,
  imageUrl: p.imageUrl,
  isActive: p.isActive,
  categoryId: p.categoryId,
  ccProductId: p.ccProductId,
  createdAt: p.createdAt.toISOString(),
  updatedAt: p.updatedAt.toISOString(),
  brand: p.brand,
  condition: p.condition,
  conditionDetail: p.conditionDetail,
  conditionDetailEn: p.conditionDetailEn,
  availability: p.availability,
  showPrice: p.showPrice,
  priceNote: p.priceNote,
  priceNoteEn: p.priceNoteEn,
  showStock: p.showStock,
  warrantyMonths: p.warrantyMonths,
  warrantyProvider: p.warrantyProvider,
  warrantyTerms: p.warrantyTerms,
  warrantyTermsEn: p.warrantyTermsEn,
  manufactureYear: p.manufactureYear,
  gallery: Array.isArray(p.gallery) ? p.gallery.filter((g): g is string => typeof g === "string") : [],
  sortOrder: p.sortOrder,
});

export const toCategory = (c: DbCategory & { _count: { products: number } }): CategoryWithCount => ({
  id: c.id,
  name: c.name,
  slug: c.slug,
  nameEn: c.nameEn,
  description: c.description,
  descriptionEn: c.descriptionEn,
  createdAt: c.createdAt.toISOString(),
  productCount: c._count.products,
});

export const toService = (s: DbService): Service => ({
  id: s.id,
  code: s.code,
  slug: s.slug,
  name: s.name,
  nameEn: s.nameEn,
  description: s.description,
  descriptionEn: s.descriptionEn,
  price: Number(s.price),
  durationMin: s.durationMin,
  imageUrl: s.imageUrl,
  isActive: s.isActive,
  groupId: s.groupId,
  createdAt: s.createdAt.toISOString(),
  updatedAt: s.updatedAt.toISOString(),
});

export const toServiceGroup = (
  g: DbServiceGroup & { _count: { services: number } }
): ServiceGroupWithCount => ({
  id: g.id,
  name: g.name,
  slug: g.slug,
  nameEn: g.nameEn,
  description: g.description,
  descriptionEn: g.descriptionEn,
  createdAt: g.createdAt.toISOString(),
  serviceCount: g._count.services,
});

export const toContent = (c: DbContent): Content => ({
  id: c.id,
  title: c.title,
  titleEn: c.titleEn,
  slug: c.slug,
  excerpt: c.excerpt,
  excerptEn: c.excerptEn,
  body: c.body,
  bodyEn: c.bodyEn,
  coverUrl: c.coverUrl,
  status: c.status,
  publishedAt: c.publishedAt?.toISOString() ?? null,
  categoryId: c.categoryId,
  createdAt: c.createdAt.toISOString(),
  updatedAt: c.updatedAt.toISOString(),
});

export const toContentCategory = (
  c: DbContentCategory & { _count: { contents: number } }
): ContentCategoryWithCount => ({
  id: c.id,
  name: c.name,
  slug: c.slug,
  nameEn: c.nameEn,
  description: c.description,
  descriptionEn: c.descriptionEn,
  createdAt: c.createdAt.toISOString(),
  contentCount: c._count.contents,
});

// ชื่อซ้ำแบบไม่สนตัวพิมพ์เล็ก/ใหญ่
export const nameTaken = (name: string) => ({ name: { equals: name, mode: "insensitive" as const } });
