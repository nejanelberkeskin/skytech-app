SET LOCAL lock_timeout='5s';
ALTER TABLE public.service_requests DROP CONSTRAINT service_requests_type_check,
 ADD CONSTRAINT service_requests_type_check CHECK (type IN ('seed_purchase','land_application','open_land_seeding','withdrawal_notice','monitoring_quote','monitoring_cancel')),
 ADD COLUMN follow_up jsonb,
 ADD COLUMN retention_due_at timestamptz,
 ADD CONSTRAINT monitoring_request_only CHECK (follow_up IS NULL OR (type='monitoring_quote' AND jsonb_typeof(follow_up)='object'));

-- No copies of email addresses, customer notes or evidence in the delivery ledger.
CREATE TABLE public.legal_deliveries (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 user_id uuid REFERENCES auth.users(id) ON DELETE CASCADE,
 request_id uuid REFERENCES public.service_requests(id) ON DELETE CASCADE,
 version text NOT NULL,
 kind text NOT NULL CHECK (kind IN ('membership','receipt','staff')),
 created_at timestamptz NOT NULL DEFAULT now(), first_try timestamptz, next_try timestamptz NOT NULL DEFAULT now(),
 provider_id text, sent_at timestamptz, lease uuid, attempts int NOT NULL DEFAULT 0,
 UNIQUE(user_id,version), UNIQUE(request_id,kind),
 CHECK ((user_id IS NOT NULL AND request_id IS NULL AND kind='membership') OR
        (user_id IS NULL AND request_id IS NOT NULL AND kind<>'membership'))
);
CREATE INDEX legal_pending ON public.legal_deliveries(next_try) WHERE sent_at IS NULL;
ALTER TABLE public.legal_deliveries ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.legal_deliveries FROM PUBLIC,anon,authenticated,service_role;
GRANT SELECT,UPDATE ON public.legal_deliveries TO service_role;
CREATE FUNCTION public.queue_membership_copy() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
BEGIN
 INSERT INTO public.legal_deliveries(user_id,version,kind) VALUES (NEW.user_id, NEW.membership_version,'membership') ON CONFLICT DO NOTHING;
 RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION public.queue_membership_copy() FROM PUBLIC,anon,authenticated;
CREATE TRIGGER membership_copy AFTER INSERT ON public.account_agreements FOR EACH ROW EXECUTE FUNCTION public.queue_membership_copy();

CREATE FUNCTION public.record_service_notice(p_token uuid,p_no text,p_type text,p_name text,p_email text,p_note text,p_locale text,p_hash text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE r public.service_requests;
BEGIN
 IF p_type NOT IN ('withdrawal_notice','monitoring_quote','monitoring_cancel') THEN RAISE EXCEPTION 'invalid type'; END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended('notice:'||p_email,0));
 SELECT * INTO r FROM public.service_requests WHERE client_token=p_token;
 IF FOUND THEN
   IF (r.type,r.email,r.contact_name,r.message,r.locale) IS DISTINCT FROM (p_type,p_email,p_name,p_note,p_locale) THEN RETURN NULL; END IF;
 ELSE
   IF (SELECT count(*) FROM public.service_requests WHERE email=p_email AND created_at>now()-interval '10 minutes' AND type=p_type)>=5 THEN RETURN NULL; END IF;
   INSERT INTO public.service_requests(client_token,request_no,type,contact_name,email,message,locale,ip_hash,source_path,consent_version,retention_due_at)
   VALUES(p_token,p_no,p_type,p_name,p_email,p_note,p_locale,p_hash,CASE WHEN p_type='withdrawal_notice' THEN '/cayma' ELSE '/ifa-kosullari' END,
    'notice-only-2026-12.2',CASE WHEN p_type<>'monitoring_quote' THEN now()+interval '10 years' END)
   RETURNING * INTO r;
   INSERT INTO public.legal_deliveries(request_id,version,kind) VALUES (r.id,'2026-12.2','receipt'),(r.id,'2026-12.2','staff');
 END IF;
 RETURN jsonb_build_object('id',r.id,'no',r.request_no,'at',r.created_at);
END $$;
REVOKE ALL ON FUNCTION public.record_service_notice FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.record_service_notice TO service_role;

CREATE FUNCTION public.claim_legal_mail(p_request uuid DEFAULT NULL)
RETURNS TABLE(id uuid, lease uuid, kind text, version text, recipient text, ref text, topic text, received timestamptz, locale text)
LANGUAGE sql SECURITY DEFINER SET search_path='' AS $$
 WITH batch AS (
 SELECT d.id,CASE WHEN d.kind='membership' THEN u.email WHEN d.kind='receipt' THEN r.email END email,
 r.request_no,r.type,r.created_at,r.locale
 FROM public.legal_deliveries d LEFT JOIN auth.users u ON u.id=d.user_id LEFT JOIN public.service_requests r ON r.id=d.request_id
 WHERE d.sent_at IS NULL AND (p_request IS NULL OR d.request_id=p_request)
 AND d.next_try<=now() AND (d.first_try IS NULL OR d.first_try>now()-interval '23 hours')
 AND (d.kind<>'membership' OR (u.email_confirmed_at IS NOT NULL AND u.email IS NOT NULL AND d.version='2026-12.2'))
 ORDER BY d.next_try LIMIT 4 FOR UPDATE OF d SKIP LOCKED
 )
 UPDATE public.legal_deliveries d SET lease=gen_random_uuid(),first_try=coalesce(d.first_try,now()),next_try=now()+interval '10 minutes',attempts=attempts+1
 FROM batch b WHERE b.id=d.id RETURNING d.id,d.lease,d.kind,d.version,b.email::text,b.request_no,b.type,b.created_at,b.locale
$$;
REVOKE ALL ON FUNCTION public.claim_legal_mail FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.claim_legal_mail TO service_role;

-- Retention review is distinct from irreversible deletion. A hold or outstanding
-- obligation must be assessed before any destruction. Keep the original closure date.
CREATE FUNCTION public.set_request_review_date() RETURNS trigger LANGUAGE plpgsql SET search_path='' AS $$
BEGIN
 IF NEW.type IN ('withdrawal_notice','monitoring_cancel') THEN RETURN NEW; END IF;
 IF NEW.status IS DISTINCT FROM OLD.status THEN
   IF NEW.status IN ('closed','spam') THEN
     NEW.retention_due_at:=now()+CASE WHEN OLD.status='converted' OR NEW.follow_up IS NOT NULL THEN interval '10 years'
       WHEN NEW.type='land_application' THEN interval '1 year' ELSE interval '2 years' END;
   ELSE NEW.retention_due_at:=NULL; END IF;
 END IF;
 RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION public.set_request_review_date FROM PUBLIC,anon,authenticated;
CREATE TRIGGER service_review_date BEFORE UPDATE OF status ON public.service_requests FOR EACH ROW EXECUTE FUNCTION public.set_request_review_date();
CREATE TABLE public.retention_reviews (
 category text NOT NULL, reference uuid NOT NULL, due_at timestamptz NOT NULL,
 PRIMARY KEY(category,reference)
);
ALTER TABLE public.retention_reviews ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.retention_reviews FROM PUBLIC,anon,authenticated,service_role;
GRANT SELECT ON public.retention_reviews TO service_role;
CREATE FUNCTION public.retired_account_review() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
BEGIN
 INSERT INTO public.retention_reviews(category,reference,due_at) VALUES('membership',OLD.id,now()+interval '2 years') ON CONFLICT DO NOTHING;
 RETURN OLD;
END $$;
REVOKE ALL ON FUNCTION public.retired_account_review FROM PUBLIC,anon,authenticated;
CREATE TRIGGER retired_account_review AFTER DELETE ON auth.users FOR EACH ROW EXECUTE FUNCTION public.retired_account_review();
CREATE VIEW public.legal_review_dates WITH (security_invoker=true) AS
 SELECT category,reference,due_at FROM public.retention_reviews
 UNION ALL SELECT 'service',id,retention_due_at FROM public.service_requests WHERE retention_due_at IS NOT NULL
 UNION ALL SELECT 'contract',id,greatest(completed_at,cancelled_at,refunded_at)+interval '10 years' FROM public.release_orders
 WHERE NOT is_test AND greatest(completed_at,cancelled_at,refunded_at) IS NOT NULL;
REVOKE ALL ON public.legal_review_dates FROM PUBLIC,anon,authenticated;
GRANT SELECT ON public.legal_review_dates TO service_role;

-- An already signed-in applicant can accept both terms at corporate application time.
CREATE FUNCTION public.record_corporate_acceptance() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
BEGIN
 IF NEW.application_legal_receipt->>'membership'='2026-12.2' AND NEW.application_legal_receipt->>'terms'='2026-12.2' THEN
   INSERT INTO public.account_agreements(user_id,terms_version,membership_version)
   VALUES (NEW.user_id,'2026-12.2','2026-12.2') ON CONFLICT DO NOTHING;
 END IF;
 RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION public.record_corporate_acceptance FROM PUBLIC,anon,authenticated;
CREATE TRIGGER corporate_acceptance AFTER INSERT ON public.corporate_accounts FOR EACH ROW EXECUTE FUNCTION public.record_corporate_acceptance();
