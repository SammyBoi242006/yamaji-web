-- Only report previous membership after validating the code or email link.
create or replace function public.waitlist_api(op text,p jsonb) returns jsonb language plpgsql set search_path='' as $$
declare
 already_verified boolean;
 m public.waitlist; t public.waitlist_tokens; j public.waitlist_email_jobs;
 cid uuid:=(p->>'id')::uuid;
 typ text; result jsonb; ok constant jsonb:='{"ok":true}';
 invalid constant jsonb:='{"error":"invalid"}'; limited constant jsonb:='{"error":"limited"}';
begin
 if op='limit' then
   if not public.waitlist_allow(p->>'key',(p->>'max')::int,(p->>'seconds')::int) then return limited; end if;
   return ok;
 elsif op='join' then
   if not public.waitlist_allow('cool:'||(p->>'key'),1,(p->>'cooldown')::int) or
      not public.waitlist_allow('mail:'||(p->>'key'),(p->>'max')::int,3600) then return limited; end if;
   insert into public.waitlist(email,utm_source,utm_medium,utm_campaign,utm_content,utm_term,landing_path)
    values(p->>'email',p->>'utm_source',p->>'utm_medium',p->>'utm_campaign',p->>'utm_content',p->>'utm_term','/')
    on conflict(email) do nothing;
   select * into m from public.waitlist where email=lower(trim(p->>'email')) for update;
   if m.status in ('pending','verified') then
    typ:=case when m.status='pending' then 'verify' else 'manage' end;
    delete from public.waitlist_tokens where member_id=m.id and purpose in ('verify','manage','code');
    update public.waitlist_email_jobs set status='cancelled' where member_id=m.id and kind in ('verify','manage') and status in ('processing','pending');
    insert into public.waitlist_tokens(member_id,purpose,token_hash,expires_at) values
     (m.id,typ,p->>'link',now()+make_interval(hours=>(p->>'hours')::int)),
     (m.id,'code',p->>'code',now()+interval '10 minutes');
    insert into public.waitlist_email_jobs(id,member_id,kind) values(cid,m.id,typ);
   end if;
   return ok;
 elsif op in ('verify','status','preferences','unsubscribe') then
   select * into m from public.waitlist where id=(select member_id from public.waitlist_tokens where token_hash=p->>'hash') for update;
   if not found or m.status not in ('pending','verified') then return invalid; end if;
   select * into t from public.waitlist_tokens where token_hash=p->>'hash' and member_id=m.id and consumed_at is null and expires_at>now() for update;
   if not found then return invalid; end if;
   if op='verify' then
    if t.purpose not in ('code','verify','manage') then return invalid; end if;
    update public.waitlist_tokens set consumed_at=now() where member_id=m.id and purpose in ('code','verify','manage') and consumed_at is null;
    already_verified:=m.status='verified';
    if not already_verified then
     update public.waitlist set status='verified',email_verified_at=now() where id=m.id returning * into m;
     if (p->>'welcome')::boolean then insert into public.waitlist_email_jobs(member_id,kind) values(m.id,'welcome'); end if;
    end if;
    insert into public.waitlist_tokens(member_id,purpose,token_hash,expires_at) values(m.id,'session',p->>'session',now()+interval '1 day');
   elsif op='unsubscribe' then
    if t.purpose not in ('unsubscribe','session') then return invalid; end if;
    update public.waitlist set status='unsubscribed',unsubscribed_at=now(),launch_consent=false,consent_marketing=false where id=m.id;
    delete from public.waitlist_tokens where member_id=m.id;
    update public.waitlist_email_jobs set status='cancelled' where member_id=m.id and status in ('pending','processing');
    return ok;
   else
    if t.purpose<>'session' or m.status<>'verified' then return invalid; end if;
    if op='preferences' then
     update public.waitlist set platform=p->>'platform',learning_goal=p->>'learning_goal',learning_level=p->>'learning_level' where id=m.id returning * into m;
    end if;
   end if;
   result:=jsonb_build_object('status',m.status,'platform',m.platform,'learning_goal',m.learning_goal,'learning_level',m.learning_level,'notified_at',m.notified_at,'launch_consent',m.launch_consent);
   if op='verify' then return result || jsonb_build_object('already_verified',already_verified); end if;
   return result;
 elsif op='claim' then
   select e.* into j from public.waitlist_email_jobs e where
    ((e.status='pending' and e.next_try<=now()) or (e.status='processing' and e.lease_until<now()))
    and (e.campaign_id is null or exists(select 1 from public.waitlist_campaigns c where c.id=e.campaign_id and c.status='running'))
    order by e.next_try limit 1 for update skip locked;
   if not found then return '{}'::jsonb; end if;
   select * into m from public.waitlist where id=j.member_id;
   if j.first_try<now()-interval '23 hours' then
    update public.waitlist_email_jobs set status='reconcile' where id=j.id; return '{"skip":true}';
   end if;
   if not m.launch_consent or (j.kind='verify' and m.status<>'pending') or
    (j.kind<>'verify' and m.status<>'verified') or (j.kind='launch' and m.notified_at is not null)
    or (j.kind in ('verify','manage') and j.created_at<now()-interval '10 minutes') then
    update public.waitlist_email_jobs set status='cancelled' where id=j.id; return '{"skip":true}';
   end if;
   if not public.waitlist_allow('budget',(p->>'budget')::int,86400) then return '{}'::jsonb; end if;
   update public.waitlist_email_jobs set status='processing',attempts=attempts+1,lease=gen_random_uuid(),lease_until=now()+interval '2 minutes',first_try=coalesce(first_try,now()) where id=j.id returning * into j;
   return jsonb_build_object('id',j.id,'email',m.email,'lease',j.lease,'kind',j.kind,'attempt',j.attempts);
 elsif op='dispatch' then
   select * into j from public.waitlist_email_jobs where id=cid and lease=(p->>'lease')::uuid and status='processing' and lease_until>now();
   if not found then return invalid; end if;
   select * into m from public.waitlist where id=j.member_id for update;
   if not found or not m.launch_consent or m.status<>(case when j.kind='verify' then 'pending' else 'verified' end)
    or (j.kind='launch' and (m.notified_at is not null or not exists(select 1 from public.waitlist_campaigns where id=j.campaign_id and status='running'))) then return invalid; end if;
   insert into public.waitlist_tokens(member_id,purpose,token_hash,expires_at) values(m.id,'unsubscribe',p->>'unsub',now()+interval '365 days') on conflict do nothing;
   return ok;
 elsif op='finish' then
   update public.waitlist_email_jobs set status=p->>'state', provider_id=p->>'provider',error_category=p->>'error',
    next_try=now()+make_interval(secs=>(p->>'retry')::int),lease_until=null,lease=null,
    accepted_at=case when p->>'state'='accepted' then now() end
    where id=cid and lease=(p->>'lease')::uuid and status='processing' returning * into j;
   if j.kind='launch' and j.status='accepted' then update public.waitlist set notified_at=now() where id=j.member_id; end if;
   return ok;
 elsif op='maintenance' then
   delete from public.waitlist_limits where expires_at<now();
   delete from public.waitlist_tokens where expires_at<now();
   delete from public.waitlist where status='pending' and created_at<now()-make_interval(days=>(p->>'days')::int);
   update public.waitlist_campaigns c set status='completed',completed_at=now() where status='running' and not exists
    (select 1 from public.waitlist_email_jobs where campaign_id=c.id and status in ('pending','processing','failed','reconcile'));
   return ok;
 end if;

 if op in ('overview','members','jobs','draft','start','pause','resume','retry','block','delete','test','export') then
   insert into public.waitlist_audit(operation,subject_id) values(op,cid);
 else raise exception 'unknown operation'; end if;
 if op='overview' then
   select jsonb_build_object('total',count(*),'verified',count(*) filter(where status='verified'),
    'organic',count(*) filter(where status='verified' and utm_source is null),
    'pending',count(*) filter(where status='pending'),'unsubscribed',count(*) filter(where status='unsubscribed'),
    'today',count(*) filter(where created_at>=current_date),'week',count(*) filter(where created_at>=date_trunc('week',now())),
    'month',count(*) filter(where created_at>=date_trunc('month',now())),
    'eligible',count(*) filter(where status='verified' and launch_consent and notified_at is null),
    'notified',count(notified_at)) into result from public.waitlist;
   return result||jsonb_build_object(
    'daily',(select jsonb_agg(d) from (select day,signups,sum(confirmed) over(order by day) as cumulative from
      (select day,sum(signups) signups,sum(confirmed) confirmed from (
       select created_at::date as day,1 as signups,0 as confirmed from public.waitlist
       union all select email_verified_at::date,0,1 from public.waitlist where email_verified_at is not null
      ) events group by day) counts order by day desc limit 90) d),
    'groups',(select jsonb_agg(g) from (select field,value,count(*) total,count(*) filter(where status='verified') verified from public.waitlist
     cross join lateral (values ('platform',platform),('level',learning_level),('goal',learning_goal),('source',utm_source),('campaign',utm_campaign)) a(field,value)
     group by field,value order by count(*) desc limit 150) g),
    'delivery',(select jsonb_agg(d) from (select status,count(*) total from public.waitlist_email_jobs group by status) d),
    'campaigns',(select jsonb_agg(c) from (select id,name,status,created_at from public.waitlist_campaigns order by created_at desc limit 20) c));
 elsif op in ('members','export') then
   return jsonb_build_object('rows',(select jsonb_agg(r) from (
    select id,email,status,platform,utm_source,created_at from public.waitlist
    where (p->>'q' is null or strpos(email,lower(p->>'q'))>0) and (p->>'status' is null or status=p->>'status')
      and (p->>'platform' is null or platform=p->>'platform') and (p->>'source' is null or utm_source=p->>'source')
      and (p->>'since' is null or created_at>=(p->>'since')::date)
    order by created_at desc,id limit 50 offset (p->>'page')::int*50) r));
 elsif op='jobs' then
   return jsonb_build_object('rows',(select jsonb_agg(r) from (
    select id,kind,status,attempts,error_category,updated_at,campaign_id from public.waitlist_email_jobs
    where status in ('failed','reconcile','bounced') order by updated_at desc limit 50 offset (p->>'page')::int*50) r));
 elsif op='block' then
   update public.waitlist set status='blocked',launch_consent=false where id=cid;
   delete from public.waitlist_tokens where member_id=cid;
   update public.waitlist_email_jobs set status='cancelled' where member_id=cid and status in ('pending','processing');
 elsif op='delete' then
   delete from public.waitlist where id=cid;
 elsif op='draft' then
   insert into public.waitlist_campaigns(name,subject) values(p->>'name','Yamaji is here. Your Japanese journey begins today.') on conflict do nothing;
 elsif op='start' then
   perform pg_advisory_xact_lock(83621932);
   if exists(select 1 from public.waitlist_campaigns where status in ('running','paused')) then return invalid; end if;
   update public.waitlist_campaigns set status='running',started_at=now() where id=cid and status='draft';
   if not found then return invalid; end if;
   insert into public.waitlist_email_jobs(member_id,campaign_id,kind)
    select id,cid,'launch' from public.waitlist where status='verified' and launch_consent and notified_at is null on conflict do nothing;
 elsif op='pause' then
   update public.waitlist_campaigns set status='paused' where id=cid and status='running';
 elsif op='resume' then
   update public.waitlist_campaigns set status='running' where id=cid and status='paused';
 elsif op='retry' then
   update public.waitlist_email_jobs set status='pending',next_try=now() where id=cid and status='failed' and first_try>now()-interval '23 hours';
 end if;
 return ok;
end $$;
