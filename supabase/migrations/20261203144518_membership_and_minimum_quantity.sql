BEGIN;
ALTER TABLE public.sales_settings ALTER COLUMN min_quantity SET DEFAULT 10;
UPDATE public.sales_settings SET min_quantity = 10, updated_at = now() WHERE min_quantity = 20;
-- Existing applications retain NULL: earlier applicants did not see these terms.
ALTER TABLE public.corporate_accounts ADD COLUMN application_legal_receipt jsonb;
CREATE TABLE public.account_agreements (
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  terms_version text NOT NULL,
  membership_version text NOT NULL,
  accepted_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, terms_version, membership_version)
);
ALTER TABLE public.account_agreements ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.account_agreements FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.account_agreements TO authenticated;
CREATE POLICY own_agreements ON public.account_agreements FOR SELECT TO authenticated USING (user_id = auth.uid());
GRANT SELECT, INSERT ON public.account_agreements TO service_role;

CREATE FUNCTION public.record_signup_agreements() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  IF NEW.raw_app_meta_data->>'provider' = 'email'
    AND NEW.raw_user_meta_data->>'terms_version' = '2026-12.2'
    AND NEW.raw_user_meta_data->>'membership_version' = '2026-12.2' THEN
    INSERT INTO public.account_agreements (user_id, terms_version, membership_version)
    VALUES (NEW.id, '2026-12.2', '2026-12.2');
  END IF;
  RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION public.record_signup_agreements() FROM PUBLIC, anon, authenticated;
CREATE TRIGGER record_signup_agreements AFTER INSERT ON auth.users
FOR EACH ROW EXECUTE FUNCTION public.record_signup_agreements();
COMMIT;
