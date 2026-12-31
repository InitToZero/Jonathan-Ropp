ALTER TABLE public.tbl_game_rules
  DROP CONSTRAINT tbl_game_rules_materials_check,
  DROP CONSTRAINT tbl_game_rules_rules_check;

ALTER TABLE public.tbl_game_rules
  ADD CONSTRAINT tbl_game_rules_materials_check CHECK (
    jsonb_typeof(jsb_materials) = 'array'
    OR (
      jsonb_typeof(jsb_materials) = 'object'
      AND COALESCE(jsonb_typeof(jsb_materials -> 'ops') = 'array', false)
    )
  ),
  ADD CONSTRAINT tbl_game_rules_rules_check CHECK (
    jsonb_typeof(jsb_rules) = 'array'
    OR (
      jsonb_typeof(jsb_rules) = 'object'
      AND COALESCE(jsonb_typeof(jsb_rules -> 'ops') = 'array', false)
    )
  );

ALTER TABLE public.tbl_game_rules
  ALTER COLUMN jsb_materials SET DEFAULT '{"ops":[{"insert":"\n"}]}'::jsonb,
  ALTER COLUMN jsb_rules SET DEFAULT '{"ops":[{"insert":"\n"}]}'::jsonb;

COMMENT ON COLUMN public.tbl_game_rules.jsb_materials IS
  'Materials stored as Quill Delta JSON; legacy JSON arrays remain supported.';

COMMENT ON COLUMN public.tbl_game_rules.jsb_rules IS
  'Rules stored as Quill Delta JSON; legacy JSON arrays remain supported.';

ALTER TABLE public.tbl_adventure_posts
  ADD COLUMN jsb_content jsonb,
  ADD CONSTRAINT adventure_post_content_delta_check CHECK (
    jsb_content IS NULL
    OR (
      jsonb_typeof(jsb_content) = 'object'
      AND COALESCE(jsonb_typeof(jsb_content -> 'ops') = 'array', false)
    )
  );

GRANT SELECT (jsb_content) ON TABLE public.tbl_adventure_posts TO anon;

COMMENT ON COLUMN public.tbl_adventure_posts.jsb_content IS
  'Adventure story stored as Quill Delta JSON; txt_content remains a plain-text compatibility copy.';
