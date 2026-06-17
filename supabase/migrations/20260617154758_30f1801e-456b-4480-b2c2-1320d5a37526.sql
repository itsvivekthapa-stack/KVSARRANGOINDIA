ALTER TABLE public.arrangements REPLICA IDENTITY FULL;
ALTER PUBLICATION supabase_realtime ADD TABLE public.arrangements;