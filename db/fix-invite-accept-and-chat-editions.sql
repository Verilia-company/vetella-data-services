-- Two access fixes, applied as targeted edits to the live functions. Apply once as database owner.
-- 1. ops_invite: accepting or declining an invitation sent to a newcomer's email compared inv.uid=me
--    with a null uid, so the ownership test became null and did not raise. Only the invited
--    member (by account, or by verified email for a newcomer invitation) may now answer it.
-- 2. discussion_room: True Face registrations signed under the international edition
--    (its own version, documents and any country) were refused, so they could not use the project chat.
do $m$
declare def text; was text; now_ text;
begin
  def:=pg_get_functiondef('workspace_private.ops_invite(uuid,jsonb)'::regprocedure);
  was:='if inv.id is null or not (inv.uid=me or (inv.uid is null and inv.email=mine)) then raise insufficient_privilege; end if;';
  now_:='if inv.id is null or not coalesce(inv.uid=me or (inv.uid is null and inv.email=mine),false) then raise insufficient_privilege; end if;';
  if position(now_ in def)=0 then
    if (length(def)-length(replace(def,was,'')))/length(was)<>1 then raise exception 'ops_invite: expected text not found'; end if;
    execute replace(def,was,now_);
  end if;

  def:=pg_get_functiondef('workspace_private.discussion_room(text,text,boolean)'::regprocedure);
  was:=$a$       and (t.body->'external'->'countries') ? (person.body->>'country')
       and jsonb_array_length(r.body->'signatures')=2
       and r.body->'signatures'->0->'document'=t.body->'external'->'documents'->0
       and r.body->'signatures'->1->'document'=t.body->'external'->'documents'->1
       and r.body->'signatures'->0->>'version'=t.body->'external'->>'version'
       and r.body->'signatures'->1->>'version'=t.body->'external'->>'version'$a$;
  now_:=$a$       and jsonb_array_length(r.body->'signatures')=2
       -- Signed under the original terms or the international edition, as termsFor() allows.
       and exists (select 1 from (values (t.body->'external'),(t.body->'external'->'international')) e(ed)
         where jsonb_typeof(e.ed)='object'
         and case when e.ed->>'scope'='international' then coalesce(person.body->>'country','')<>''
           else coalesce((e.ed->'countries') ? (person.body->>'country'),false) end
         and r.body->'signatures'->0->'document'=e.ed->'documents'->0
         and r.body->'signatures'->1->'document'=e.ed->'documents'->1
         and r.body->'signatures'->0->>'version'=e.ed->>'version'
         and r.body->'signatures'->1->>'version'=e.ed->>'version')$a$;
  if position('Signed under the original terms or the international edition' in def)=0 then
    if (length(def)-length(replace(def,was,'')))/length(was)<>1 then raise exception 'discussion_room: expected text not found'; end if;
    execute replace(def,was,now_);
  end if;
end $m$;
notify pgrst,'reload schema';
