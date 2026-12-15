CREATE OR REPLACE FUNCTION prevent_controlled_drug_record_mutation()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  RAISE EXCEPTION 'controlled_drug_records is append-only'
    USING ERRCODE = '55000';
END;
$$;

CREATE TRIGGER controlled_drug_records_prevent_update_delete
BEFORE UPDATE OR DELETE ON "controlled_drug_records"
FOR EACH ROW
EXECUTE FUNCTION prevent_controlled_drug_record_mutation();
