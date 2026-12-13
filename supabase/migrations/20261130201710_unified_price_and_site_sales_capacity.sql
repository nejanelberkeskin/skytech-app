-- Apply as ONE recorded transaction, with new sales paused and a verified backup.
-- Local preparation only. Does not rewrite orders, invoices, contracts or seed-release facts.
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '30s';
LOCK TABLE public.lands, public.sales_settings IN SHARE ROW EXCLUSIVE MODE;

-- Fail before changing prices if an area is unknown or existing commitments would be lost.
DO $$ BEGIN
  IF EXISTS (SELECT 1 FROM public.release_orders WHERE NOT is_test AND status IN ('draft','awaiting_payment')) THEN
    RAISE EXCEPTION 'Unsettled checkouts must be reconciled before changing prices';
  END IF;
  IF EXISTS (SELECT 1 FROM public.lands WHERE is_public AND status = 'open'
      AND (area_hectares IS NULL OR area_hectares <= 0)) THEN
    RAISE EXCEPTION 'Set the treated area for every open public site before applying sales capacity';
  END IF;
  IF EXISTS (SELECT 1 FROM public.lands WHERE area_hectares IS NOT NULL AND
      (round(area_hectares::numeric, 2) * 5000 < coalesce(filled_seeds,0)::bigint + coalesce(reserved_seeds,0)::bigint
       OR round(area_hectares::numeric, 2) * 5000 NOT BETWEEN 1 AND 100000000)) THEN
    RAISE EXCEPTION 'New sales capacity is invalid or below existing commitments; reconcile without deleting counters';
  END IF;
END $$;

UPDATE public.sales_settings SET unit_price_kurus = 4000, seed_ball_unit_price_kurus = 4000, updated_at = now();
ALTER TABLE public.sales_settings ALTER COLUMN unit_price_kurus SET DEFAULT 4000,
  ALTER COLUMN seed_ball_unit_price_kurus SET DEFAULT 4000,
  ADD CONSTRAINT sales_settings_unified_price CHECK (unit_price_kurus = seed_ball_unit_price_kurus);

UPDATE public.lands SET area_hectares = round(area_hectares::numeric, 2),
  capacity_seeds = (round(area_hectares::numeric, 2) * 5000)::integer WHERE area_hectares IS NOT NULL;
ALTER TABLE public.lands ADD CONSTRAINT lands_hectare_sales_capacity CHECK (
  (area_hectares IS NULL AND NOT (is_public AND status = 'open')) OR
  (area_hectares IS NOT NULL AND area_hectares > 0 AND area_hectares <= 20000
    AND area_hectares = round(area_hectares::numeric, 2)
    AND capacity_seeds = area_hectares * 5000
    AND capacity_seeds >= coalesce(filled_seeds,0)::bigint + coalesce(reserved_seeds,0)::bigint)
);
COMMENT ON COLUMN public.lands.capacity_seeds IS 'Private sales limit: treated area hectares × 5000 service units; NOT physical seed quantity.';

-- Keep the 015 public column whitelist. Table grants would override column restrictions.
REVOKE SELECT ON public.lands FROM PUBLIC, anon, authenticated;
REVOKE SELECT (capacity_seeds, filled_seeds, reserved_seeds) ON public.lands FROM PUBLIC, anon, authenticated;
GRANT SELECT (
  id, slug, name, region, province, district, area_hectares, is_fire_affected,
  fire_year, work_type, species_slugs, name_i18n, summary_i18n, cover_image,
  gallery, video_url, status, is_public, is_corporate, lat, lng, sort_order,
  created_at, updated_at, product_type
) ON public.lands TO anon, authenticated;

-- No raw inventory is returned, even to the web server. Test orders and unpaid holds never count as sold.
-- Legacy B2B quotes are not site purchases; they do not contribute without a site order.
CREATE FUNCTION public.site_sales_progress()
RETURNS TABLE (land_id uuid, sales_percent integer)
LANGUAGE sql STABLE SECURITY INVOKER SET search_path = ''
AS $$
  SELECT l.id, least(100, floor(coalesce(s.sold,0) * 100::numeric / l.capacity_seeds))::integer
  FROM public.lands l
  LEFT JOIN (
    SELECT o.land_id, sum(o.quantity)::numeric sold
    FROM public.release_orders o
    WHERE NOT o.is_test AND o.paid_at IS NOT NULL
      AND o.status IN ('paid','confirmed','scheduled','released','monitoring','completed','withdrawal_requested','cancelled_by_seller')
      AND coalesce(o.payment_meta->>'capacityHeld','true') <> 'false'
    GROUP BY o.land_id
  ) s ON s.land_id = l.id
  WHERE l.is_public AND l.status IN ('open','full') AND l.capacity_seeds > 0;
$$;
REVOKE ALL ON FUNCTION public.site_sales_progress() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.site_sales_progress() TO service_role;
