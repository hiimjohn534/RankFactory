-- Optional Supabase schema. Apply only to a chosen project after review.
-- Membership provisioning is administrative; clients cannot grant themselves membership.
create table public.organizations(id uuid primary key default gen_random_uuid(), name text not null);
create table public.memberships(organization_id uuid not null references public.organizations(id),user_id uuid not null references auth.users(id),primary key(organization_id,user_id));
alter table public.organizations enable row level security;
alter table public.memberships enable row level security;
create policy membership_self on public.memberships for select to authenticated using(user_id=(select auth.uid()));
create policy organization_member on public.organizations for select to authenticated using(exists(select 1 from public.memberships m where m.organization_id=id and m.user_id=(select auth.uid())));
create table public.domains(
 id uuid primary key,organization_id uuid not null references public.organizations(id),body jsonb not null,
 hostname text generated always as (body->>'hostname') stored,
 unique(organization_id,id),unique(organization_id,hostname),check(body->>'id'=id::text));
create table public.projects(
 id uuid primary key,organization_id uuid not null references public.organizations(id),body jsonb not null,
 domain_id uuid generated always as ((body->>'domainId')::uuid) stored,
 revision integer generated always as ((body->>'revision')::integer) stored,
 unique(organization_id,id),foreign key(organization_id,domain_id) references public.domains(organization_id,id),check(body->>'id'=id::text));
create table public.project_versions(
 organization_id uuid not null,project_id uuid not null,revision integer not null,configuration jsonb not null,
 primary key(organization_id,project_id,revision),foreign key(organization_id,project_id) references public.projects(organization_id,id));
create table public.research_sources(
 id text not null,organization_id uuid not null,project_id uuid not null,title text not null,url text,status text not null check(status in ('fixture','unverified','verified')),note text not null,
 primary key(organization_id,project_id,id),foreign key(organization_id,project_id) references public.projects(organization_id,id));
create table public.claims(
 id text not null,organization_id uuid not null,project_id uuid not null,claim_text text not null,status text not null check(status in ('fixture','unverified','verified')),assumptions jsonb not null,
 primary key(organization_id,project_id,id),foreign key(organization_id,project_id) references public.projects(organization_id,id));
create table public.claim_sources(
 organization_id uuid not null,project_id uuid not null,claim_id text not null,source_id text not null,
 primary key(organization_id,project_id,claim_id,source_id),foreign key(organization_id,project_id,claim_id) references public.claims(organization_id,project_id,id) on delete cascade,
 foreign key(organization_id,project_id,source_id) references public.research_sources(organization_id,project_id,id));
create table public.pages(
 organization_id uuid not null,project_id uuid not null,slug text not null,title text not null,description text not null,content text not null,edited boolean not null default false,
 primary key(organization_id,project_id,slug),foreign key(organization_id,project_id) references public.projects(organization_id,id));
create table public.page_sources(
 organization_id uuid not null,project_id uuid not null,slug text not null,source_id text not null,
 primary key(organization_id,project_id,slug,source_id),foreign key(organization_id,project_id,slug) references public.pages(organization_id,project_id,slug) on delete cascade,
 foreign key(organization_id,project_id,source_id) references public.research_sources(organization_id,project_id,id));
create table public.jobs(
 id uuid primary key,organization_id uuid not null references public.organizations(id),body jsonb not null,
 project_id uuid generated always as ((body->>'projectId')::uuid) stored,
 state text generated always as (body->>'state') stored,
 idempotency_key text generated always as (body->>'idempotencyKey') stored,
 unique(organization_id,id),unique(organization_id,idempotency_key),foreign key(organization_id,project_id) references public.projects(organization_id,id),check(body->>'id'=id::text));
create table public.artifacts(
 id uuid primary key,organization_id uuid not null references public.organizations(id),body jsonb not null,
 project_id uuid generated always as ((body->>'projectId')::uuid) stored,
 content_hash text generated always as (body->>'hash') stored,
 unique(organization_id,id),foreign key(organization_id,project_id) references public.projects(organization_id,id),check(body->>'id'=id::text));
create table public.quality_findings(
 organization_id uuid not null,artifact_id uuid not null,ordinal integer not null,code text not null,severity text not null,scope text not null,message text not null,automated boolean not null,
 primary key(organization_id,artifact_id,ordinal),foreign key(organization_id,artifact_id) references public.artifacts(organization_id,id));
create table public.schedules(
 id uuid primary key,organization_id uuid not null references public.organizations(id),body jsonb not null,
 project_id uuid generated always as ((body->>'projectId')::uuid) stored,
 unique(organization_id,project_id),foreign key(organization_id,project_id) references public.projects(organization_id,id),check(body->>'id'=id::text));
-- Security invoker: runs under the caller's RLS, never a service-role bypass.
create function public.rankfactory_project_snapshot() returns trigger language plpgsql security invoker set search_path='' as $$
begin
 insert into public.project_versions values(new.organization_id,new.id,new.revision,new.body->'site');
 delete from public.claim_sources where organization_id=new.organization_id and project_id=new.id;
 delete from public.page_sources where organization_id=new.organization_id and project_id=new.id;
 delete from public.claims where organization_id=new.organization_id and project_id=new.id;
 delete from public.pages where organization_id=new.organization_id and project_id=new.id;
 delete from public.research_sources where organization_id=new.organization_id and project_id=new.id;
 insert into public.research_sources select s->>'id',new.organization_id,new.id,s->>'title',s->>'url',s->>'status',s->>'note' from jsonb_array_elements(new.body#>'{site,sources}') s;
 insert into public.claims select c->>'id',new.organization_id,new.id,c->>'text',c->>'status',c->'assumptions' from jsonb_array_elements(new.body#>'{site,claims}') c;
 insert into public.claim_sources select new.organization_id,new.id,c->>'id',jsonb_array_elements_text(c->'sourceIds') from jsonb_array_elements(new.body#>'{site,claims}') c;
 insert into public.pages select new.organization_id,new.id,p->>'slug',p->>'title',p->>'description',p->>'body',(p->>'edited')::boolean from jsonb_array_elements(new.body#>'{site,pages}') p;
 insert into public.page_sources select new.organization_id,new.id,p->>'slug',jsonb_array_elements_text(p->'sourceIds') from jsonb_array_elements(new.body#>'{site,pages}') p;
 update public.artifacts set body=jsonb_set(body,'{approvedHash}','null'::jsonb) where organization_id=new.organization_id and project_id=new.id;
 return new;
end;$$;
create trigger project_snapshot after insert or update on public.projects for each row execute function public.rankfactory_project_snapshot();
do $$declare t text;begin
 foreach t in array array['domains','projects','project_versions','research_sources','claims','claim_sources','pages','page_sources','jobs','artifacts','quality_findings','schedules'] loop
 execute format('alter table public.%I enable row level security',t);
 execute format('create policy organization_scope on public.%I for all to authenticated using (exists(select 1 from public.memberships m where m.organization_id=%I.organization_id and m.user_id=(select auth.uid()))) with check (exists(select 1 from public.memberships m where m.organization_id=%I.organization_id and m.user_id=(select auth.uid())))',t,t,t);
 execute format('grant select,insert,update,delete on public.%I to authenticated',t);
 end loop;
end;$$;
grant select on public.organizations,public.memberships to authenticated;
revoke all on function public.rankfactory_project_snapshot() from public,anon;
grant execute on function public.rankfactory_project_snapshot() to authenticated;
