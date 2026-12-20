CREATE TABLE public.tbl_game_rules (
  uid_primary_key uuid NOT NULL DEFAULT gen_random_uuid(),
  txt_title text NOT NULL,
  txt_number_of_players text NOT NULL,
  txt_estimated_game_time text NOT NULL,
  txt_description text NOT NULL DEFAULT ''::text,
  jsb_materials jsonb NOT NULL DEFAULT '[]'::jsonb,
  jsb_rules jsonb NOT NULL DEFAULT '[]'::jsonb,
  tmz_created_at timestamp with time zone NOT NULL DEFAULT now(),
  tmz_updated_at timestamp with time zone NOT NULL DEFAULT now(),
  bool_active boolean NOT NULL DEFAULT true,
  uid_created_by uuid,
  uid_updated_by uuid,
  CONSTRAINT tbl_game_rules_pkey PRIMARY KEY (uid_primary_key),
  CONSTRAINT tbl_game_rules_title_check CHECK (char_length(btrim(txt_title)) > 0),
  CONSTRAINT tbl_game_rules_players_check CHECK (char_length(btrim(txt_number_of_players)) > 0),
  CONSTRAINT tbl_game_rules_time_check CHECK (char_length(btrim(txt_estimated_game_time)) > 0),
  CONSTRAINT tbl_game_rules_materials_check CHECK (jsonb_typeof(jsb_materials) = 'array'),
  CONSTRAINT tbl_game_rules_rules_check CHECK (jsonb_typeof(jsb_rules) = 'array'),
  CONSTRAINT tbl_game_rules_created_by_fkey FOREIGN KEY (uid_created_by) REFERENCES auth.users(id) ON DELETE SET NULL,
  CONSTRAINT tbl_game_rules_updated_by_fkey FOREIGN KEY (uid_updated_by) REFERENCES auth.users(id) ON DELETE SET NULL
);

ALTER TABLE public.tbl_game_rules ENABLE ROW LEVEL SECURITY;

CREATE OR REPLACE FUNCTION public.set_game_rules_updated()
  RETURNS trigger
  LANGUAGE plpgsql
  SET search_path TO ''
AS $function$
BEGIN
  new.tmz_updated_at = pg_catalog.now();
  new.uid_updated_by = auth.uid();
  RETURN new;
END;
$function$;

CREATE TRIGGER game_rules_updated
  BEFORE UPDATE ON public.tbl_game_rules
  FOR EACH ROW
  EXECUTE FUNCTION public.set_game_rules_updated();

CREATE POLICY "Anyone can read tbl_game_rules" ON public.tbl_game_rules
  FOR SELECT
  TO anon, authenticated
  USING (bool_active = true);

CREATE POLICY "Signed-in members can add tbl_game_rules" ON public.tbl_game_rules
  FOR INSERT
  TO authenticated
  WITH CHECK (uid_created_by = (SELECT auth.uid()));

CREATE POLICY "Signed-in members can edit tbl_game_rules" ON public.tbl_game_rules
  FOR UPDATE
  TO authenticated
  USING (true)
  WITH CHECK (true);

GRANT EXECUTE ON FUNCTION public.set_game_rules_updated() TO PUBLIC, anon, authenticated;
GRANT SELECT ON TABLE public.tbl_game_rules TO anon;
GRANT SELECT, INSERT, UPDATE ON TABLE public.tbl_game_rules TO authenticated;

COMMENT ON TABLE public.tbl_game_rules IS 'Table to hold game rules.';
COMMENT ON COLUMN public.tbl_game_rules.txt_number_of_players IS 'Number or range of players supported by the game.';
COMMENT ON COLUMN public.tbl_game_rules.txt_estimated_game_time IS 'Estimated time to play the game.';
COMMENT ON COLUMN public.tbl_game_rules.jsb_materials IS 'Array of materials needed to play the game.';
COMMENT ON COLUMN public.tbl_game_rules.jsb_rules IS 'Ordered array of game rules.';
