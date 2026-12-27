CREATE FUNCTION public.true_face_brief(service_key text) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO '' AS $$
BEGIN
 PERFORM workspace_private.authorize(service_key);
 RETURN (SELECT jsonb_build_object('title',body->>'title','description',body->>'description',
   'projectDetails',body->>'projectDetails','submissionsOpen',body->>'submissionsOpen','submissionsClose',body->>'submissionsClose',
   'peopleCap',body->'peopleCap','joined',body->'joined','deliveryCap',body->'deliveryCap','received',body->'received')
 FROM workspace_private.records WHERE kind='task' AND id='true-face-2026'
 AND body->>'status'='published' AND coalesce(body->>'assignee','')=''
 AND coalesce(body->>'stage','Confirmed')='Confirmed' AND body->'external'->>'provider'='Train Plex'
 AND body->'external'->'countries'='["Uganda"]'::jsonb);
END $$;
REVOKE ALL ON FUNCTION public.true_face_brief(text) FROM PUBLIC, authenticated;
GRANT EXECUTE ON FUNCTION public.true_face_brief(text) TO anonymous;
NOTIFY pgrst, 'reload schema';
