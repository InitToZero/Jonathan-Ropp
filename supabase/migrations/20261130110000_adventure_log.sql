CREATE SCHEMA IF NOT EXISTS adventure_private;
REVOKE ALL ON SCHEMA adventure_private FROM PUBLIC, anon, authenticated;

CREATE TABLE adventure_private.adventure_log_admins (
  uid_user uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE
);

ALTER TABLE adventure_private.adventure_log_admins ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE adventure_private.adventure_log_admins FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.is_adventure_log_admin()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $function$
  SELECT EXISTS (
    SELECT 1
    FROM adventure_private.adventure_log_admins AS admins
    WHERE admins.uid_user = auth.uid()
  );
$function$;

REVOKE ALL ON FUNCTION public.is_adventure_log_admin() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.is_adventure_log_admin() TO authenticated;

CREATE TABLE public.tbl_adventure_posts (
  uid_primary_key uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  txt_title text NOT NULL CHECK (char_length(btrim(txt_title)) BETWEEN 1 AND 160),
  txt_location text NOT NULL DEFAULT '',
  txt_summary text NOT NULL CHECK (char_length(btrim(txt_summary)) BETWEEN 1 AND 500),
  txt_content text NOT NULL CHECK (char_length(btrim(txt_content)) BETWEEN 1 AND 50000),
  dte_start_date date,
  dte_end_date date,
  txt_photo_path text,
  uid_created_by uuid NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE RESTRICT,
  tmz_created_at timestamptz NOT NULL DEFAULT now(),
  uid_updated_by uuid DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE SET NULL,
  tmz_updated_at timestamptz NOT NULL DEFAULT now(),
  bool_active boolean NOT NULL DEFAULT false,
  CONSTRAINT adventure_post_date_order CHECK (
    dte_start_date IS NULL OR dte_end_date IS NULL OR dte_end_date >= dte_start_date
  )
);

ALTER TABLE public.tbl_adventure_posts ENABLE ROW LEVEL SECURITY;

CREATE INDEX tbl_adventure_posts_public_order
  ON public.tbl_adventure_posts (bool_active, dte_start_date DESC NULLS LAST, tmz_created_at DESC);

CREATE OR REPLACE FUNCTION public.set_adventure_post_updated()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = ''
AS $function$
BEGIN
  NEW.tmz_updated_at = pg_catalog.now();
  NEW.uid_updated_by = auth.uid();
  RETURN NEW;
END;
$function$;

CREATE TRIGGER adventure_posts_updated
  BEFORE UPDATE ON public.tbl_adventure_posts
  FOR EACH ROW
  EXECUTE FUNCTION public.set_adventure_post_updated();

CREATE POLICY "Anyone can read published adventure posts"
  ON public.tbl_adventure_posts
  FOR SELECT
  TO anon, authenticated
  USING (bool_active);

CREATE POLICY "Adventure log author can read all posts"
  ON public.tbl_adventure_posts
  FOR SELECT
  TO authenticated
  USING (public.is_adventure_log_admin());

CREATE POLICY "Adventure log author can add posts"
  ON public.tbl_adventure_posts
  FOR INSERT
  TO authenticated
  WITH CHECK (
    public.is_adventure_log_admin()
    AND uid_created_by = auth.uid()
  );

CREATE POLICY "Adventure log author can edit posts"
  ON public.tbl_adventure_posts
  FOR UPDATE
  TO authenticated
  USING (public.is_adventure_log_admin())
  WITH CHECK (
    public.is_adventure_log_admin()
    AND uid_created_by = auth.uid()
  );

CREATE POLICY "Adventure log author can delete posts"
  ON public.tbl_adventure_posts
  FOR DELETE
  TO authenticated
  USING (public.is_adventure_log_admin());

REVOKE ALL ON TABLE public.tbl_adventure_posts FROM PUBLIC, anon, authenticated;
GRANT SELECT (
  uid_primary_key,
  txt_title,
  txt_location,
  txt_summary,
  txt_content,
  dte_start_date,
  dte_end_date,
  txt_photo_path,
  tmz_created_at,
  tmz_updated_at,
  bool_active
) ON TABLE public.tbl_adventure_posts TO anon;
GRANT SELECT ON TABLE public.tbl_adventure_posts TO authenticated;
GRANT INSERT, UPDATE, DELETE ON TABLE public.tbl_adventure_posts TO authenticated;
REVOKE ALL ON FUNCTION public.set_adventure_post_updated() FROM PUBLIC, anon, authenticated;

INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'adventure-photos',
  'adventure-photos',
  true,
  5242880,
  ARRAY['image/jpeg', 'image/png', 'image/webp']
);

CREATE POLICY "Anyone can read adventure photos"
  ON storage.objects
  FOR SELECT
  TO anon, authenticated
  USING (bucket_id = 'adventure-photos');

CREATE POLICY "Adventure log author can upload photos"
  ON storage.objects
  FOR INSERT
  TO authenticated
  WITH CHECK (
    bucket_id = 'adventure-photos'
    AND (storage.foldername(name))[1] = 'adventures'
    AND public.is_adventure_log_admin()
  );

CREATE POLICY "Adventure log author can update photos"
  ON storage.objects
  FOR UPDATE
  TO authenticated
  USING (bucket_id = 'adventure-photos' AND public.is_adventure_log_admin())
  WITH CHECK (
    bucket_id = 'adventure-photos'
    AND (storage.foldername(name))[1] = 'adventures'
    AND public.is_adventure_log_admin()
  );

CREATE POLICY "Adventure log author can delete photos"
  ON storage.objects
  FOR DELETE
  TO authenticated
  USING (bucket_id = 'adventure-photos' AND public.is_adventure_log_admin());
