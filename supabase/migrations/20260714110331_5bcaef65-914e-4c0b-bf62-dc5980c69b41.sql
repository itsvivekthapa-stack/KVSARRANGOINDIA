REVOKE EXECUTE ON FUNCTION public.request_admin_access(text) FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.reject_admin_access(uuid, text) FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.set_user_role(uuid, public.app_role) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.request_admin_access(text) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.reject_admin_access(uuid, text) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.set_user_role(uuid, public.app_role) TO authenticated, service_role;