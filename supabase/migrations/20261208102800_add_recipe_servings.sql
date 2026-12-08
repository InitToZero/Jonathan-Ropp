ALTER TABLE public.tbl_recipes
  ADD COLUMN txt_servings text;,
  ADD CONSTRAINT tblrecipes_txtservings_check
    CHECK (txt_servings IS NULL OR char_length(txt_servings) <= 30);

COMMENT ON COLUMN public.tbl_recipes.txt_servings IS 'Number of servings the recipe makes.';
