ALTER TABLE public.tbl_recipes
  DROP CONSTRAINT tblrecipes_jsbingredients_check,
  DROP CONSTRAINT tblrecipes_jsbdirections_check;

ALTER TABLE public.tbl_recipes
  ADD CONSTRAINT tblrecipes_jsbingredients_check CHECK (
    jsonb_typeof(jsb_ingredients) = 'array'
    OR (
      jsonb_typeof(jsb_ingredients) = 'object'
      AND COALESCE(jsonb_typeof(jsb_ingredients -> 'ops') = 'array', false)
    )
  ),
  ADD CONSTRAINT tblrecipes_jsbdirections_check CHECK (
    jsonb_typeof(jsb_directions) = 'array'
    OR (
      jsonb_typeof(jsb_directions) = 'object'
      AND COALESCE(jsonb_typeof(jsb_directions -> 'ops') = 'array', false)
    )
  );

ALTER TABLE public.tbl_recipes
  ALTER COLUMN jsb_ingredients SET DEFAULT '{"ops":[{"insert":"\n"}]}'::jsonb,
  ALTER COLUMN jsb_directions SET DEFAULT '{"ops":[{"insert":"\n"}]}'::jsonb;

COMMENT ON COLUMN public.tbl_recipes.jsb_ingredients IS
  'Recipe ingredients stored as Quill Delta JSON; legacy JSON arrays remain supported.';

COMMENT ON COLUMN public.tbl_recipes.jsb_directions IS
  'Recipe directions stored as Quill Delta JSON; legacy JSON arrays remain supported.';
