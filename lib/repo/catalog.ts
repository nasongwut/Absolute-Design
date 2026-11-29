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
  name: p.name,
  description: p.description,
  price: Number(p.price),
  stock: p.stock,
  lowStockAt: p.lowStockAt,
  imageUrl: p.imageUrl,
  isActive: p.isActive,
  categoryId: p.categoryId,
  createdAt: p.createdAt.toISOString(),
  updatedAt: p.updatedAt.toISOString(),
});

export const toCategory = (c: DbCategory & { _count: { products: number } }): CategoryWithCount => ({
  id: c.id,
  name: c.name,
  description: c.description,
  createdAt: c.createdAt.toISOString(),
  productCount: c._count.products,
});

export const toService = (s: DbService): Service => ({
  id: s.id,
  code: s.code,
  name: s.name,
  description: s.description,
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
  description: g.description,
  createdAt: g.createdAt.toISOString(),
  serviceCount: g._count.services,
});

export const toContent = (c: DbContent): Content => ({
  id: c.id,
  title: c.title,
  slug: c.slug,
  excerpt: c.excerpt,
  body: c.body,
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
  description: c.description,
  createdAt: c.createdAt.toISOString(),
  contentCount: c._count.contents,
});

// ชื่อซ้ำแบบไม่สนตัวพิมพ์เล็ก/ใหญ่
export const nameTaken = (name: string) => ({ name: { equals: name, mode: "insensitive" as const } });
