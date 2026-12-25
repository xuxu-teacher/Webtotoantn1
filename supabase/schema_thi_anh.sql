-- ============================================================
-- WEB TỔ TOÁN — THI THỬ TIẾNG ANH TRỰC TUYẾN (đề chuẩn THPT: Phần A trắc nghiệm + Phần B tự luận)
-- Chạy SAU file schema_cham_phieu.sql (cần bảng teachers, hàm is_approved()).
-- Supabase → SQL Editor → dán toàn bộ file → Run. Chạy lại nhiều lần vẫn an toàn.
--
-- Bảo mật (giống phân hệ Thi thử đa môn):
--  • Đề + đáp án nằm trong eng_exams, CHỈ giáo viên tạo đề đọc/sửa được (RLS).
--  • Học sinh không cần tài khoản: vào bằng LINK NGẮN (slug); mọi thao tác qua các hàm eng_* (security definer):
--    đề gửi đi đã BỎ đáp án, chấm điểm + kiểm tra hạn giờ ngay trên máy chủ.
--  • Giáo viên phúc khảo bằng eng_override / eng_regrade_exam (chỉ chủ đề thi mới gọi được).
-- ============================================================

create extension if not exists fuzzystrmatch;

create table if not exists eng_exams (
  id uuid primary key default gen_random_uuid(),
  teacher_id uuid not null default auth.uid() references teachers(id) on delete cascade,
  slug text unique,                               -- link ngắn: /de/<slug>
  title text not null default 'Đề thi thử Tiếng Anh',
  header jsonb not null default '{}'::jsonb,      -- {dept, school, exam_name, school_year, subject, code}
  duration_min int not null default 60 check (duration_min between 5 and 300),
  settings jsonb not null default '{}'::jsonb,    -- {shuffle_questions, shuffle_options, tab_warning, show_result, max_attempts, open_at, close_at}
  is_open boolean not null default false,
  groups jsonb not null default '[]'::jsonb,      -- [{id, kind, part, instruction_html, title, passage_html, source_html}]
  questions jsonb not null default '[]'::jsonb,   -- [{id, no, group, kind, part, stem_html, lines, opening, closing, options, correct, answers, lead_html, tail, requirement_html, cue, points, explanation_html}]
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists eng_exams_teacher_idx on eng_exams (teacher_id, created_at desc);

create table if not exists eng_attempts (
  id uuid primary key default gen_random_uuid(),
  exam_id uuid not null references eng_exams(id) on delete cascade,
  token text not null default replace(gen_random_uuid()::text, '-', ''),
  student_name text not null,
  class_name text not null default '',
  student_no text not null default '',            -- số báo danh (tùy chọn)
  started_at timestamptz not null default now(),
  deadline timestamptz not null,
  submitted_at timestamptz,
  answers jsonb not null default '{}'::jsonb,     -- {qid: "B" | "protect"}
  detail jsonb,                                   -- {qid: {s: điểm máy chấm, st: ok|no|blank|review}}
  overrides jsonb not null default '{}'::jsonb,   -- {qid: {s: điểm giáo viên cho, note}}
  score_a numeric,
  score_b numeric,
  score numeric,                                  -- tổng (đã tính cả phúc khảo)
  max_score numeric,
  tab_switches int not null default 0
);
create index if not exists eng_attempts_exam_idx on eng_attempts (exam_id, submitted_at);
-- Bản cập nhật 25/12/2026: mã lần bấm "Bắt đầu" của máy học sinh. Mạng chập chờn làm mất phản hồi thì bấm lại vẫn nhận ĐÚNG lượt cũ,
-- không sinh lượt "ma" và không bị trừ mất lượt làm bài.
alter table eng_attempts add column if not exists client_key text;
create unique index if not exists eng_attempts_client_idx on eng_attempts (exam_id, client_key) where client_key is not null;

-- ---------- RLS ----------
alter table eng_exams enable row level security;
alter table eng_attempts enable row level security;

drop policy if exists own_eng_exams on eng_exams;
create policy own_eng_exams on eng_exams for all
  using (teacher_id = auth.uid() and is_approved())
  with check (teacher_id = auth.uid() and is_approved());

drop policy if exists own_eng_attempts_select on eng_attempts;
create policy own_eng_attempts_select on eng_attempts for select
  using (exists (select 1 from eng_exams e where e.id = exam_id and e.teacher_id = auth.uid()) and is_approved());
drop policy if exists own_eng_attempts_delete on eng_attempts;
create policy own_eng_attempts_delete on eng_attempts for delete
  using (exists (select 1 from eng_exams e where e.id = exam_id and e.teacher_id = auth.uid()) and is_approved());
-- cập nhật điểm chỉ qua eng_override / eng_regrade_exam; học sinh không có quyền trực tiếp trên 2 bảng.

create or replace function eng_touch() returns trigger language plpgsql as $$
begin new.updated_at := now(); return new; end $$;
drop trigger if exists eng_exams_touch on eng_exams;
create trigger eng_exams_touch before update on eng_exams for each row execute function eng_touch();

-- ---------- CHUẨN HOÁ & SO KHỚP CÂU TỰ LUẬN (Phần B) ----------
-- Quy tắc: không phân biệt hoa/thường; bỏ khoảng trắng thừa; bỏ dấu câu . , ? ! ; : " ( ) (kể cả dấu cuối câu);
-- mở rộng viết tắt: don't→do not, can't→cannot, won't→will not, 'm→am, 're→are, 've→have, 'll→will, 'd→would,
-- let's→let us, 's→is (hoặc has — thử cả hai). Dấu gạch nối và dấu nháy sở hữu giữ nguyên ý nghĩa.
create or replace function eng_norm(s text, as_has boolean default false) returns text language plpgsql immutable as $$
declare t text := lower(coalesce(s, ''));
begin
  t := translate(t, '’‘`´“”', '''''''''""');
  t := regexp_replace(t, '<[^>]+>', ' ', 'g');
  t := replace(replace(t, '&nbsp;', ' '), '&amp;', '&');
  t := regexp_replace(t, '\mwon''t\M', 'will not', 'g');
  t := regexp_replace(t, '\mcan''t\M', 'cannot', 'g');
  t := regexp_replace(t, '\mshan''t\M', 'shall not', 'g');
  t := regexp_replace(t, '\mlet''s\M', 'let us', 'g');
  t := regexp_replace(t, 'n''t\M', ' not', 'g');
  t := regexp_replace(t, '''m\M', ' am', 'g');
  t := regexp_replace(t, '''re\M', ' are', 'g');
  t := regexp_replace(t, '''ve\M', ' have', 'g');
  t := regexp_replace(t, '''ll\M', ' will', 'g');
  t := regexp_replace(t, '''d\M', ' would', 'g');
  t := regexp_replace(t, '''s\M', case when as_has then ' has' else ' is' end, 'g');
  t := regexp_replace(t, '\mcan not\M', 'cannot', 'g');
  t := regexp_replace(t, '[.,?!;:"()]', ' ', 'g');
  t := replace(t, '''', '');
  t := regexp_replace(t, '[[:space:]]+', ' ', 'g');
  return trim(t);
end $$;

-- Bỏ phần gợi ý mở đầu (sau mũi tên →) nếu học sinh/giáo viên gõ lại cả phần đó
create or replace function eng_strip_lead(s text, lead text, as_has boolean) returns text language plpgsql immutable as $$
declare n text := eng_norm(s, as_has); l text := eng_norm(lead, as_has);
begin
  if l <> '' and (n = l or left(n, length(l) + 1) = l || ' ') then
    n := trim(substr(n, length(l) + 1));
  end if;
  return n;
end $$;

create or replace function eng_sorted_tokens(s text) returns text language sql immutable as $$
  select coalesce(string_agg(w, ' ' order by w), '') from unnest(string_to_array(s, ' ')) as w where w <> ''
$$;

-- Chấm một câu. Trả về {s: điểm, st: 'ok' | 'no' | 'blank' | 'review'}
--  review = viết gần đúng (sai chính tả nhẹ / đảo trật tự từ) → 0 điểm tạm thời, cờ "Cần giáo viên xem lại".
-- search_path có cả "extensions": levenshtein (fuzzystrmatch) nằm ở public hay extensions đều chạy được khi nộp bài.
create or replace function eng_score_q(q jsonb, ans text) returns jsonb language plpgsql immutable set search_path = public, extensions as $$
declare
  pts numeric := coalesce((q->>'points')::numeric, 0);
  kind text := q->>'kind';
  lead text := coalesce(q->>'lead_html', '');
  a text; sa text; sb text; ta text; tb text; d int; th int; best int := 1000000; reviewed boolean := false;
begin
  if ans is null or btrim(ans) = '' then return jsonb_build_object('s', 0, 'st', 'blank'); end if;
  if q->>'part' = 'A' then
    return case when upper(btrim(ans)) = upper(coalesce(q->>'correct', '')) then jsonb_build_object('s', pts, 'st', 'ok')
                else jsonb_build_object('s', 0, 'st', 'no') end;
  end if;
  -- Phần B
  sa := eng_strip_lead(ans, case when kind = 'rewrite' then lead else '' end, false);
  sb := eng_strip_lead(ans, case when kind = 'rewrite' then lead else '' end, true);
  if sa = '' then return jsonb_build_object('s', 0, 'st', 'blank'); end if;
  for a in select jsonb_array_elements_text(coalesce(q->'answers', '[]'::jsonb)) loop
    ta := eng_strip_lead(a, case when kind = 'rewrite' then lead else '' end, false);
    tb := eng_strip_lead(a, case when kind = 'rewrite' then lead else '' end, true);
    if ta = '' then continue; end if;
    if sa = ta or sb = tb then return jsonb_build_object('s', pts, 'st', 'ok'); end if;
    d := least(levenshtein(left(sa, 255), left(ta, 255)), levenshtein(left(sb, 255), left(tb, 255)));
    th := case when length(ta) < 4 then 0 when length(ta) <= 8 then 1 when length(ta) <= 25 then 2 else least(12, floor(length(ta) * 0.12)::int) end;
    if d <= th or eng_sorted_tokens(sa) = eng_sorted_tokens(ta) then reviewed := true; end if;
    best := least(best, d);
  end loop;
  if reviewed then return jsonb_build_object('s', 0, 'st', 'review'); end if;
  return jsonb_build_object('s', 0, 'st', 'no');
end $$;

-- Chấm cả bài: trả {qid: {s, st}}
create or replace function eng_grade(questions jsonb, answers jsonb) returns jsonb language plpgsql immutable as $$
declare q jsonb; det jsonb := '{}'::jsonb;
begin
  for q in select * from jsonb_array_elements(questions) loop
    det := det || jsonb_build_object(q->>'id', eng_score_q(q, answers ->> (q->>'id')));
  end loop;
  return det;
end $$;

-- Tính lại tổng điểm từ điểm máy chấm + phúc khảo của giáo viên
create or replace function eng_recompute(p_attempt uuid) returns void language plpgsql volatile security definer set search_path = public as $$
declare a eng_attempts; e eng_exams; q jsonb; s numeric; ta numeric := 0; tb numeric := 0; mx numeric := 0; pts numeric;
begin
  select * into a from eng_attempts where id = p_attempt;
  if not found then return; end if;
  select * into e from eng_exams where id = a.exam_id;
  for q in select * from jsonb_array_elements(e.questions) loop
    pts := coalesce((q->>'points')::numeric, 0);
    mx := mx + pts;
    s := coalesce((a.overrides -> (q->>'id') ->> 's')::numeric, (a.detail -> (q->>'id') ->> 's')::numeric, 0);
    s := greatest(0, least(s, pts));
    if q->>'part' = 'A' then ta := ta + s; else tb := tb + s; end if;
  end loop;
  update eng_attempts set score_a = round(ta, 3), score_b = round(tb, 3), score = round(ta + tb, 3), max_score = mx where id = p_attempt;
end $$;

-- ---------- HÀM PHỤ CHO ĐỀ ----------
create or replace function eng_room_open(e eng_exams) returns boolean language sql stable as $$
  select e.is_open
    and (nullif(e.settings->>'open_at', '') is null or now() >= (e.settings->>'open_at')::timestamptz)
    and (nullif(e.settings->>'close_at', '') is null or now() <= (e.settings->>'close_at')::timestamptz)
$$;

-- Đề gửi cho học sinh: bỏ đáp án, bỏ lời giải
create or replace function eng_paper(e eng_exams) returns jsonb language sql stable as $$
  select jsonb_build_object(
    'id', e.id, 'title', e.title, 'header', e.header, 'duration_min', e.duration_min,
    'settings', e.settings - 'open_at' - 'close_at',
    'groups', e.groups,
    'questions', coalesce((
      select jsonb_agg(q - 'correct' - 'answers' - 'explanation_html' - 'review' - 'review_note' order by idx)
      from jsonb_array_elements(e.questions) with ordinality as qq(q, idx)
    ), '[]'::jsonb)
  )
$$;

-- ---------- HÀM CHO HỌC SINH (không cần đăng nhập) ----------
create or replace function eng_room(p_slug text) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare e eng_exams;
begin
  select * into e from eng_exams where slug = lower(trim(p_slug));
  if not found then raise exception 'Không có đề thi với link này.'; end if;
  return jsonb_build_object(
    'title', e.title, 'header', e.header, 'duration_min', e.duration_min,
    'open', eng_room_open(e), 'open_at', e.settings->>'open_at', 'close_at', e.settings->>'close_at',
    'count_a', (select count(*) from jsonb_array_elements(e.questions) q where q->>'part' = 'A'),
    'count_b', (select count(*) from jsonb_array_elements(e.questions) q where q->>'part' = 'B'),
    'max_attempts', coalesce(nullif(e.settings->>'max_attempts', '')::int, 0),
    'tab_warning', coalesce((e.settings->>'tab_warning')::boolean, false)
  );
end $$;

-- Chuẩn hoá họ tên / lớp để đếm lượt: không phân biệt hoa thường, khoảng trắng thừa, kiểu gõ dấu
create or replace function eng_who(p_name text, p_class text) returns text language sql immutable as $$
  select lower(btrim(regexp_replace(normalize(coalesce(p_name, ''), NFC), '[[:space:]]+', ' ', 'g'))) || '|' ||
         lower(regexp_replace(normalize(coalesce(p_class, ''), NFC), '[[:space:]./-]+', '', 'g'))
$$;

drop function if exists eng_start(text, text, text, text);
create or replace function eng_start(p_slug text, p_name text, p_class text, p_sbd text default '', p_client text default null) returns jsonb
language plpgsql volatile security definer set search_path = public as $$
declare e eng_exams; a eng_attempts; dl timestamptz; maxa int; used int; ck text := left(nullif(btrim(p_client), ''), 64);
begin
  select * into e from eng_exams where slug = lower(trim(p_slug));
  if not found then raise exception 'Không có đề thi với link này.'; end if;
  -- cùng một lần bấm "Bắt đầu" (gửi lại vì rớt mạng) → trả lại đúng lượt đã tạo
  if ck is not null then
    perform pg_advisory_xact_lock(hashtextextended(e.id::text || ck, 1));
    select * into a from eng_attempts where exam_id = e.id and client_key = ck;
    if found and a.submitted_at is null then
      return jsonb_build_object('attempt', a.id, 'token', a.token, 'deadline', a.deadline, 'now', now(), 'answers', a.answers, 'paper', eng_paper(e));
    elsif found then ck := null;
    end if;
  end if;
  if not eng_room_open(e) then raise exception 'Đề thi chưa mở hoặc đã đóng.'; end if;
  if length(trim(coalesce(p_name, ''))) < 2 then raise exception 'Nhập họ và tên.'; end if;
  if length(trim(coalesce(p_class, ''))) < 1 then raise exception 'Nhập lớp.'; end if;
  maxa := coalesce(nullif(e.settings->>'max_attempts', '')::int, 0);
  if maxa > 0 then
    -- khoá theo học sinh: mở nhiều tab bấm cùng lúc cũng không vượt được số lượt
    perform pg_advisory_xact_lock(hashtextextended(e.id::text || eng_who(p_name, p_class), 2));
    select count(*) into used from eng_attempts where exam_id = e.id and eng_who(student_name, class_name) = eng_who(p_name, p_class);
    if used >= maxa then
      if exists (select 1 from eng_attempts where exam_id = e.id and submitted_at is null and deadline > now() and eng_who(student_name, class_name) = eng_who(p_name, p_class)) then
        raise exception 'Bạn đang có một bài làm dở của đề này. Xin giáo viên "Mã làm tiếp" để mở lại bài đó.';
      end if;
      raise exception 'Bạn đã dùng hết % lượt làm bài của đề này.', maxa;
    end if;
  end if;
  dl := now() + make_interval(mins => e.duration_min);
  if nullif(e.settings->>'close_at', '') is not null and (e.settings->>'close_at')::timestamptz < dl then
    dl := (e.settings->>'close_at')::timestamptz;
  end if;
  insert into eng_attempts (exam_id, student_name, class_name, student_no, deadline, client_key)
  values (e.id, left(regexp_replace(trim(p_name), '[[:space:]]+', ' ', 'g'), 80), left(trim(p_class), 20), left(trim(coalesce(p_sbd, '')), 20), dl, ck)
  returning * into a;
  return jsonb_build_object('attempt', a.id, 'token', a.token, 'deadline', a.deadline, 'now', now(), 'paper', eng_paper(e));
end $$;

create or replace function eng_resume(p_attempt uuid, p_token text) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare a eng_attempts; e eng_exams;
begin
  select * into a from eng_attempts where id = p_attempt and token = p_token;
  if not found then raise exception 'Không tìm thấy bài làm.'; end if;
  select * into e from eng_exams where id = a.exam_id;
  return jsonb_build_object('attempt', a.id, 'token', a.token, 'deadline', a.deadline, 'now', now(),
    'submitted', a.submitted_at is not null, 'answers', a.answers, 'tabs', a.tab_switches, 'paper', eng_paper(e));
end $$;

-- Làm tiếp trên máy khác / trình duyệt khác bằng "Mã làm tiếp" (6 kí tự đầu của token, giáo viên thấy ở trang Kết quả)
create or replace function eng_resume_code(p_slug text, p_code text) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare a eng_attempts; c text := lower(regexp_replace(coalesce(p_code, ''), '[^0-9a-zA-Z]', '', 'g'));
begin
  if length(c) <> 6 then raise exception 'Mã làm tiếp gồm 6 kí tự.'; end if;
  select t.* into a from eng_attempts t join eng_exams x on x.id = t.exam_id
    where x.slug = lower(trim(p_slug)) and t.submitted_at is null and t.deadline > now() and left(t.token, 6) = c limit 1;
  if not found then raise exception 'Mã làm tiếp không đúng, hoặc bài đã nộp / đã hết giờ.'; end if;
  return eng_resume(a.id, a.token);
end $$;

create or replace function eng_save(p_attempt uuid, p_token text, p_answers jsonb, p_tabs int default null) returns boolean
language plpgsql volatile security definer set search_path = public as $$
begin
  if p_answers is not null and (jsonb_typeof(p_answers) <> 'object' or length(p_answers::text) > 200000) then raise exception 'Bài làm không hợp lệ.'; end if;
  update eng_attempts set answers = coalesce(p_answers, answers), tab_switches = greatest(tab_switches, coalesce(p_tabs, 0))
  where id = p_attempt and token = p_token and submitted_at is null and now() <= deadline + interval '2 minutes';
  return found;
end $$;

create or replace function eng_submit(p_attempt uuid, p_token text, p_answers jsonb, p_tabs int default null) returns jsonb
language plpgsql volatile security definer set search_path = public as $$
declare a eng_attempts; e eng_exams; ans jsonb; show text;
begin
  if p_answers is not null and (jsonb_typeof(p_answers) <> 'object' or length(p_answers::text) > 200000) then raise exception 'Bài làm không hợp lệ.'; end if;
  select * into a from eng_attempts where id = p_attempt and token = p_token for update;
  if not found then raise exception 'Không tìm thấy bài làm.'; end if;
  select * into e from eng_exams where id = a.exam_id;
  if a.submitted_at is null then
    -- quá hạn quá 2 phút: giữ câu trả lời đã lưu lần cuối, không nhận câu trả lời mới
    ans := case when now() <= a.deadline + interval '2 minutes' then coalesce(p_answers, a.answers) else a.answers end;
    update eng_attempts set answers = ans, detail = eng_grade(e.questions, ans), submitted_at = now(),
      tab_switches = greatest(tab_switches, coalesce(p_tabs, 0))
    where id = a.id;
    perform eng_recompute(a.id);
    select * into a from eng_attempts where id = p_attempt;
  end if;
  show := coalesce(nullif(e.settings->>'show_result', ''), 'full');
  -- giữ kín đáp án đến khi đóng đề: em nộp sớm không xem được để nhắc bạn / làm lại
  if show = 'full' and coalesce((e.settings->>'key_after_close')::boolean, false) and eng_room_open(e) then show := 'score'; end if;
  if show = 'none' then return jsonb_build_object('submitted', true, 'show', 'none'); end if;
  return jsonb_build_object(
    'submitted', true, 'show', show, 'score', a.score, 'max', a.max_score, 'score_a', a.score_a, 'score_b', a.score_b,
    'started_at', a.started_at, 'submitted_at', a.submitted_at,
    'detail', a.detail, 'overrides', a.overrides, 'answers', a.answers,
    'key', case when show = 'full' then e.questions else null end
  );
end $$;

-- ---------- HÀM CHO GIÁO VIÊN (chỉ chủ đề thi) ----------
-- Phúc khảo: ghi đè điểm 1 câu (0..điểm câu) + nhận xét; p_score = null → bỏ ghi đè, về điểm máy chấm
create or replace function eng_override(p_attempt uuid, p_qid text, p_score numeric, p_note text default '') returns jsonb
language plpgsql volatile security definer set search_path = public as $$
declare a eng_attempts; e eng_exams; q jsonb; pts numeric;
begin
  select * into a from eng_attempts where id = p_attempt for update;
  if not found then raise exception 'Không tìm thấy bài làm.'; end if;
  select * into e from eng_exams where id = a.exam_id;
  if e.teacher_id <> auth.uid() or not is_approved() then raise exception 'Bạn không có quyền chấm đề này.'; end if;
  select x into q from jsonb_array_elements(e.questions) x where x->>'id' = p_qid;
  if q is null then raise exception 'Không có câu hỏi này.'; end if;
  pts := coalesce((q->>'points')::numeric, 0);
  if p_score is null then
    update eng_attempts set overrides = overrides - p_qid where id = a.id;
  else
    update eng_attempts set overrides = overrides || jsonb_build_object(p_qid, jsonb_build_object(
      's', greatest(0, least(p_score, pts)), 'note', left(coalesce(p_note, ''), 500))) where id = a.id;
  end if;
  perform eng_recompute(a.id);
  select * into a from eng_attempts where id = p_attempt;
  return jsonb_build_object('overrides', a.overrides, 'score_a', a.score_a, 'score_b', a.score_b, 'score', a.score, 'max', a.max_score);
end $$;

-- Sửa đáp án trong đề xong → chấm lại toàn bộ bài đã nộp (giữ nguyên phúc khảo của giáo viên)
create or replace function eng_regrade_exam(p_exam uuid) returns int
language plpgsql volatile security definer set search_path = public as $$
declare e eng_exams; r record; n int := 0;
begin
  select * into e from eng_exams where id = p_exam;
  if not found or e.teacher_id <> auth.uid() or not is_approved() then raise exception 'Bạn không có quyền chấm đề này.'; end if;
  for r in select id, answers from eng_attempts where exam_id = p_exam and submitted_at is not null loop
    update eng_attempts set detail = eng_grade(e.questions, r.answers) where id = r.id;
    perform eng_recompute(r.id);
    n := n + 1;
  end loop;
  return n;
end $$;

-- Thu bài quá giờ chưa nộp (máy tắt, mất mạng, đóng tab): chấm theo câu trả lời đã lưu lần cuối
create or replace function eng_collect(p_exam uuid) returns int
language plpgsql volatile security definer set search_path = public as $$
declare e eng_exams; r record; n int := 0;
begin
  select * into e from eng_exams where id = p_exam;
  if not found or e.teacher_id <> auth.uid() or not is_approved() then raise exception 'Bạn không có quyền với đề này.'; end if;
  for r in select id, answers from eng_attempts where exam_id = p_exam and submitted_at is null and now() > deadline + interval '2 minutes' for update skip locked loop
    update eng_attempts set detail = eng_grade(e.questions, r.answers), submitted_at = deadline where id = r.id;
    perform eng_recompute(r.id);
    n := n + 1;
  end loop;
  return n;
end $$;

-- Cho làm tiếp / cộng giờ cho một học sinh gặp sự cố: mở lại bài (kể cả đã nộp), còn ít nhất p_minutes phút kể từ bây giờ
create or replace function eng_reopen(p_attempt uuid, p_minutes int) returns timestamptz
language plpgsql volatile security definer set search_path = public as $$
declare a eng_attempts; e eng_exams;
begin
  if p_minutes is null or p_minutes < 1 or p_minutes > 300 then raise exception 'Số phút phải từ 1 đến 300.'; end if;
  select * into a from eng_attempts where id = p_attempt for update;
  if not found then raise exception 'Không tìm thấy bài làm.'; end if;
  select * into e from eng_exams where id = a.exam_id;
  if e.teacher_id <> auth.uid() or not is_approved() then raise exception 'Bạn không có quyền với đề này.'; end if;
  update eng_attempts set submitted_at = null, detail = null, score_a = null, score_b = null, score = null,
    deadline = greatest(case when submitted_at is null then deadline else now() end, now() + make_interval(mins => p_minutes))
  where id = a.id returning * into a;
  return a.deadline;
end $$;

revoke all on function eng_collect(uuid), eng_reopen(uuid, int) from public, anon;
grant execute on function eng_collect(uuid), eng_reopen(uuid, int) to authenticated;
revoke all on function eng_resume_code(text, text) from public;
grant execute on function eng_resume_code(text, text) to anon, authenticated;
revoke all on function eng_room(text), eng_start(text, text, text, text, text), eng_resume(uuid, text), eng_save(uuid, text, jsonb, int), eng_submit(uuid, text, jsonb, int) from public;
grant execute on function eng_room(text), eng_start(text, text, text, text, text), eng_resume(uuid, text), eng_save(uuid, text, jsonb, int), eng_submit(uuid, text, jsonb, int) to anon, authenticated;
revoke all on function eng_override(uuid, text, numeric, text), eng_regrade_exam(uuid), eng_recompute(uuid) from public, anon;
grant execute on function eng_override(uuid, text, numeric, text), eng_regrade_exam(uuid) to authenticated;
revoke all on function eng_paper(eng_exams) from public, anon;

notify pgrst, 'reload schema';
