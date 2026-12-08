DROP POLICY IF EXISTS "Anyone can read published adventure posts"
  ON public.tbl_adventure_posts;

DROP POLICY IF EXISTS "Adventure log author can read all posts"
  ON public.tbl_adventure_posts;

CREATE POLICY "Anyone can read all adventure posts"
  ON public.tbl_adventure_posts
  FOR SELECT
  TO anon, authenticated
  USING (true);
