
ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS avatar_url TEXT,
  ADD COLUMN IF NOT EXISTS banner_url TEXT,
  ADD COLUMN IF NOT EXISTS tagline TEXT;

DROP POLICY IF EXISTS "Profile media readable by authenticated" ON storage.objects;
CREATE POLICY "Profile media readable by authenticated"
ON storage.objects FOR SELECT TO authenticated
USING (bucket_id = 'profile-media');

DROP POLICY IF EXISTS "Users can upload to their own profile folder" ON storage.objects;
CREATE POLICY "Users can upload to their own profile folder"
ON storage.objects FOR INSERT TO authenticated
WITH CHECK (
  bucket_id = 'profile-media'
  AND auth.uid()::text = (storage.foldername(name))[1]
);

DROP POLICY IF EXISTS "Users can update their own profile media" ON storage.objects;
CREATE POLICY "Users can update their own profile media"
ON storage.objects FOR UPDATE TO authenticated
USING (
  bucket_id = 'profile-media'
  AND auth.uid()::text = (storage.foldername(name))[1]
);

DROP POLICY IF EXISTS "Users can delete their own profile media" ON storage.objects;
CREATE POLICY "Users can delete their own profile media"
ON storage.objects FOR DELETE TO authenticated
USING (
  bucket_id = 'profile-media'
  AND auth.uid()::text = (storage.foldername(name))[1]
);
