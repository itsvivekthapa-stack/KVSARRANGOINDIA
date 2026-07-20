
-- The 'ingestion' bucket is written and read only via signed URLs minted by the
-- backend service role. No direct authenticated-role access. This keeps artifact
-- retrieval fully controlled by the Ingestion service (tenant scoping happens
-- when the signed URL is created, not on the storage object row).
CREATE POLICY "ingestion bucket: no direct authenticated access"
  ON storage.objects FOR SELECT TO authenticated
  USING (false);

CREATE POLICY "ingestion bucket: no direct authenticated writes"
  ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (bucket_id <> 'ingestion');
