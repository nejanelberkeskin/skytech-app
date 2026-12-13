import { NextRequest, NextResponse } from "next/server";
import { createServiceRoleClient } from "@/lib/supabase/server";
import { getClientIP } from "@/lib/admin-auth";
import { requirePermission, requireAnyPermission } from "@/lib/admin/permissions";
import { z } from "zod";
import { auditLog } from "@/lib/admin/audit";

// The legacy catalogue includes prices and stock; full sales.pricing.manage is the single authority.
const fields = z.object({
 slug:z.string().trim().min(1).max(120).regex(/^[a-z0-9-]+$/), name:z.string().trim().min(1).max(200),
 latin_name:z.string().max(200).optional(), emoji:z.string().max(20).optional(), color:z.string().max(100).optional(),
 description:z.string().max(5000).optional(), price:z.number().finite().min(0).max(1000000),
 stock:z.number().int().min(0).max(2147483647).optional(), max_order_qty:z.number().int().min(1).max(1000000).optional(),
 is_active:z.boolean().optional(), sort_order:z.number().int().min(0).max(1000000).optional(),
});
const invalid = () => NextResponse.json({error:"Geçersiz katalog bilgisi."},{status:400});
// GET — Tüm ürünleri listele
export async function GET(request: NextRequest) {
  const { error: authError } = await requireAnyPermission(request, ["sales.pricing.manage"], { mfa: false });
  if (authError) return authError;
  const supabase = createServiceRoleClient();
  const { data, error } = await supabase
    .from("seed_catalog")
    .select("*")
    .order("sort_order", { ascending: true });

  if (error) {
    return NextResponse.json({ error: "Katalog işlemi tamamlanamadı." }, { status: 500 });
  }
  return NextResponse.json(data);
}

// POST — Yeni ürün ekle
export async function POST(req: NextRequest) {
  const { admin, error: authError } = await requirePermission(req, "sales.pricing.manage");
  if (authError) return authError;
  const supabase = createServiceRoleClient();
  const parsed = fields.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return invalid();
  const body = parsed.data;

  const { slug, name, latin_name, emoji, color, description, price, stock, max_order_qty, is_active, sort_order } = body;

  if (!slug || !name || price == null) {
    return NextResponse.json({ error: "slug, name ve price zorunludur." }, { status: 400 });
  }

  const { data, error } = await supabase
    .from("seed_catalog")
    .insert({
      slug,
      name,
      latin_name: latin_name || "",
      emoji: emoji || "🌱",
      color: color || "from-green-600 to-green-800",
      description: description || "",
      price,
      stock: stock ?? 0,
      max_order_qty: max_order_qty ?? 500,
      is_active: is_active ?? true,
      sort_order: sort_order ?? 0,
    })
    .select()
    .single();

  if (error) {
    return NextResponse.json({ error: "Katalog işlemi tamamlanamadı." }, { status: 500 });
  }

  const warnings = await auditLog(supabase, {
    admin: admin!,
    action: "CREATE",
    entity: "catalog",
    entityId: data.id,
    details: { slug, name, price, stock, is_active },
    ip: getClientIP(req),
  });

  return NextResponse.json({ ...data, warnings }, { status: 201 });
}

// PUT — Ürün güncelle (mass-assignment whitelist)
const CATALOG_UPDATE_FIELDS = [
  "slug", "name", "latin_name", "emoji", "color", "description",
  "price", "stock", "max_order_qty", "is_active", "sort_order",
] as const;

export async function PUT(req: NextRequest) {
  const { admin, error: authError } = await requirePermission(req, "sales.pricing.manage");
  if (authError) return authError;
  const supabase = createServiceRoleClient();
  const parsed = fields.partial().extend({id:z.string().uuid()}).safeParse(await req.json().catch(() => null));
  if (!parsed.success) return invalid();
  const body = parsed.data;
  const { id } = body;

  if (!id) {
    return NextResponse.json({ error: "id zorunludur." }, { status: 400 });
  }

  // Sadece izin verilen alanları al — id/created_at/updated_at vb. silinir.
  const updates: Record<string, unknown> = {};
  for (const field of CATALOG_UPDATE_FIELDS) {
    if (field in body && body[field] !== undefined) updates[field] = body[field];
  }
  if (Object.keys(updates).length === 0) {
    return NextResponse.json({ error: "Güncellenecek alan yok." }, { status: 400 });
  }

  const { data, error } = await supabase
    .from("seed_catalog")
    .update(updates)
    .eq("id", id)
    .select()
    .single();

  if (error) {
    return NextResponse.json({ error: "Katalog işlemi tamamlanamadı." }, { status: 500 });
  }

  const warnings = await auditLog(supabase, {
    admin: admin!,
    action: "UPDATE",
    entity: "catalog",
    entityId: id,
    details: updates,
    ip: getClientIP(req),
  });

  return NextResponse.json({ ...data, warnings });
}

// DELETE — Ürün sil
export async function DELETE(req: NextRequest) {
  const { admin, error: authError } = await requirePermission(req, "sales.pricing.manage");
  if (authError) return authError;
  const supabase = createServiceRoleClient();
  const parsed = z.object({id:z.string().uuid()}).safeParse(await req.json().catch(() => null));
  if (!parsed.success) return invalid();
  const { id } = parsed.data;

  if (!id) {
    return NextResponse.json({ error: "id zorunludur." }, { status: 400 });
  }

  const { error } = await supabase
    .from("seed_catalog")
    .delete()
    .eq("id", id);

  if (error) {
    return NextResponse.json({ error: "Katalog işlemi tamamlanamadı." }, { status: 500 });
  }

  const warnings = await auditLog(supabase, {
    admin: admin!,
    action: "DELETE",
    entity: "catalog",
    entityId: id,
    details: {},
    ip: getClientIP(req),
  });

  return NextResponse.json({ success: true, warnings });
}
