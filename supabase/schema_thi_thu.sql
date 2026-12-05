-- ============================================================
-- WEB TỔ TOÁN — THI THỬ TRỰC TUYẾN ĐA MÔN
-- Chạy SAU file schema_cham_phieu.sql (cần bảng teachers, hàm is_approved()).
-- Supabase → SQL Editor → dán toàn bộ file → Run. Chạy lại nhiều lần vẫn an toàn.
--
-- Nguyên tắc bảo mật:
--  • Đề + đáp án nằm trong bảng thi_exams, CHỈ giáo viên tạo đề đọc/sửa được (RLS).
--  • Học sinh không cần tài khoản: vào bằng MÃ PHÒNG, mọi thao tác qua các hàm thi_* (security definer)
--    — hàm trả đề đã BỎ đáp án, chấm điểm ngay trên máy chủ, kiểm tra hạn giờ trên máy chủ.
-- ============================================================

create table if not exists thi_exams (
  id uuid primary key default gen_random_uuid(),
  teacher_id uuid not null default auth.uid() references teachers(id) on delete cascade,
  title text not null default 'Đề thi thử',
  subject text not null default 'toan',          -- toan, ly, hoa, sinh, van, anh, su, dia, tin, gdktpl, khac
  grade int not null default 12 check (grade between 6 and 12),
  duration_min int not null default 90 check (duration_min between 5 and 300),
  shuffle_questions boolean not null default true,
  shuffle_options boolean not null default true,
  show_result text not null default 'full' check (show_result in ('none', 'score', 'full')),
  scoring text not null default 'ministry' check (scoring in ('ministry', 'equal')),
  room_code text unique,
  is_open boolean not null default false,
  open_at timestamptz,
  close_at timestamptz,
  passages jsonb not null default '[]'::jsonb,   -- [{id, title, html}]
  questions jsonb not null default '[]'::jsonb,  -- [{id, part, passage, content_html, options:[{key, html, correct?}], correct_answer, explanation_html, points}]
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists thi_exams_teacher_idx on thi_exams (teacher_id, created_at desc);

create table if not exists thi_attempts (
  id uuid primary key default gen_random_uuid(),
  exam_id uuid not null references thi_exams(id) on delete cascade,
  token text not null default replace(gen_random_uuid()::text, '-', ''),
  student_name text not null,
  class_name text not null default '',
  started_at timestamptz not null default now(),
  deadline timestamptz not null,
  submitted_at timestamptz,
  answers jsonb not null default '{}'::jsonb,
  detail jsonb,                                  -- {qid: điểm đạt}
  score numeric,                                 -- điểm phần tự chấm (trắc nghiệm, Đ/S, trả lời ngắn)
  essay_scores jsonb not null default '{}'::jsonb, -- {qid: điểm tự luận do giáo viên chấm}
  max_score numeric,
  tab_switches int not null default 0
);
create index if not exists thi_attempts_exam_idx on thi_attempts (exam_id, submitted_at);

-- ---------- RLS ----------
alter table thi_exams enable row level security;
alter table thi_attempts enable row level security;

drop policy if exists own_thi_exams on thi_exams;
create policy own_thi_exams on thi_exams for all
  using (teacher_id = auth.uid() and is_approved())
  with check (teacher_id = auth.uid() and is_approved());

drop policy if exists own_thi_attempts_select on thi_attempts;
create policy own_thi_attempts_select on thi_attempts for select
  using (exists (select 1 from thi_exams e where e.id = exam_id and e.teacher_id = auth.uid()) and is_approved());
drop policy if exists own_thi_attempts_update on thi_attempts;
create policy own_thi_attempts_update on thi_attempts for update
  using (exists (select 1 from thi_exams e where e.id = exam_id and e.teacher_id = auth.uid()) and is_approved())
  with check (exists (select 1 from thi_exams e where e.id = exam_id and e.teacher_id = auth.uid()) and is_approved());
drop policy if exists own_thi_attempts_delete on thi_attempts;
create policy own_thi_attempts_delete on thi_attempts for delete
  using (exists (select 1 from thi_exams e where e.id = exam_id and e.teacher_id = auth.uid()) and is_approved());
-- học sinh KHÔNG có quyền trực tiếp trên 2 bảng; chỉ dùng các hàm bên dưới.

-- ---------- HÀM PHỤ ----------
create or replace function thi_touch() returns trigger language plpgsql as $$
begin new.updated_at := now(); return new; end $$;
drop trigger if exists thi_exams_touch on thi_exams;
create trigger thi_exams_touch before update on thi_exams for each row execute function thi_touch();

-- Phòng đang mở cho học sinh vào?
create or replace function thi_room_open(e thi_exams) returns boolean language sql stable as $$
  select e.is_open and (e.open_at is null or now() >= e.open_at) and (e.close_at is null or now() <= e.close_at)
$$;

-- Đề gửi cho học sinh: bỏ đáp án, bỏ lời giải, bỏ cờ đúng/sai của từng ý
create or replace function thi_paper(e thi_exams) returns jsonb language sql stable as $$
  select jsonb_build_object(
    'id', e.id, 'title', e.title, 'subject', e.subject, 'grade', e.grade, 'duration_min', e.duration_min,
    'shuffle_questions', e.shuffle_questions, 'shuffle_options', e.shuffle_options,
    'passages', e.passages,
    'questions', coalesce((
      select jsonb_agg(
        jsonb_build_object(
          'id', q->>'id', 'part', q->>'part', 'passage', q->'passage', 'content_html', q->>'content_html', 'points', q->'points',
          'options', coalesce((select jsonb_agg(o - 'correct' order by ord) from jsonb_array_elements(coalesce(q->'options', '[]'::jsonb)) with ordinality as t(o, ord)), '[]'::jsonb)
        ) order by idx)
      from jsonb_array_elements(e.questions) with ordinality as qq(q, idx)
    ), '[]'::jsonb)
  )
$$;

-- Chuẩn hoá câu trả lời ngắn: bỏ khoảng trắng, chữ thường, dấu phẩy thập phân -> dấu chấm
create or replace function thi_norm(s text) returns text language sql immutable as $$
  select lower(replace(regexp_replace(coalesce(s, ''), '\s+', '', 'g'), ',', '.'))
$$;

-- Đổi chuỗi số ("1,5", "-3/4", "2.") sang numeric; không phải số -> null
create or replace function thi_num(s text) returns numeric language plpgsql immutable as $$
declare t text := thi_norm(s); a numeric; b numeric;
begin
  if t ~ '^[-+]?[0-9]+(\.[0-9]*)?$' or t ~ '^[-+]?\.[0-9]+$' then return t::numeric; end if;
  if t ~ '^[-+]?[0-9]+(\.[0-9]+)?/[-+]?[0-9]+(\.[0-9]+)?$' then
    a := split_part(t, '/', 1)::numeric; b := split_part(t, '/', 2)::numeric;
    if b = 0 then return null; end if;
    return a / b;
  end if;
  return null;
exception when others then return null;
end $$;

-- Chấm một câu (không gồm tự luận). Trả về điểm đạt được.
create or replace function thi_score_q(q jsonb, ans jsonb, scoring text) returns numeric language plpgsql immutable as $$
declare
  pts numeric := coalesce((q->>'points')::numeric, 0);
  part text := q->>'part';
  n_ok int := 0; n_all int := 0; o jsonb; given jsonb;
  keys text[]; k text; a numeric; b numeric;
begin
  if ans is null or ans = 'null'::jsonb then return 0; end if;
  if part = 'mcq' then
    return case when ans #>> '{}' = q->>'correct_answer' then pts else 0 end;
  elsif part = 'true_false' then
    if jsonb_typeof(ans) <> 'object' then return 0; end if;
    for o in select * from jsonb_array_elements(coalesce(q->'options', '[]'::jsonb)) loop
      n_all := n_all + 1;
      given := ans -> (o->>'key');
      if given is not null and jsonb_typeof(given) = 'boolean' and given::text::boolean = coalesce((o->>'correct')::boolean, false) then
        n_ok := n_ok + 1;
      end if;
    end loop;
    if n_all = 0 then return 0; end if;
    if scoring = 'equal' then return round(pts * n_ok / n_all, 4); end if;
    -- quy chế Bộ GD&ĐT: đúng 1/2/3/4 ý -> 10% / 25% / 50% / 100% điểm câu
    return pts * (case least(n_ok, 4) when 1 then 0.1 when 2 then 0.25 when 3 then 0.5 when 4 then 1 else 0 end);
  elsif part = 'short_answer' then
    -- chấp nhận nhiều đáp án ngăn bằng dấu ; (VD: "0,5;1/2")
    keys := string_to_array(coalesce(q->>'correct_answer', ''), ';');
    foreach k in array keys loop
      if trim(k) = '' then continue; end if;
      if thi_norm(ans #>> '{}') = thi_norm(k) then return pts; end if;
      a := thi_num(ans #>> '{}'); b := thi_num(k);
      if a is not null and b is not null and abs(a - b) < 1e-9 then return pts; end if;
    end loop;
    return 0;
  end if;
  return 0; -- essay: giáo viên chấm
end $$;

-- ---------- CÁC HÀM CHO HỌC SINH (không cần đăng nhập) ----------

-- Thông tin phòng thi (sảnh chờ)
create or replace function thi_room(p_code text) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare e thi_exams;
begin
  select * into e from thi_exams where room_code = upper(trim(p_code));
  if not found then raise exception 'Không có phòng thi mã %', upper(trim(p_code)); end if;
  return jsonb_build_object(
    'title', e.title, 'subject', e.subject, 'grade', e.grade, 'duration_min', e.duration_min,
    'open', thi_room_open(e), 'open_at', e.open_at, 'close_at', e.close_at,
    'counts', (select jsonb_object_agg(p, c) from (select q->>'part' p, count(*) c from jsonb_array_elements(e.questions) q group by 1) s)
  );
end $$;

-- Bắt đầu làm bài: tạo lượt thi, trả mã lượt + đề (đã bỏ đáp án) + hạn nộp
create or replace function thi_start(p_code text, p_name text, p_class text) returns jsonb
language plpgsql volatile security definer set search_path = public as $$
declare e thi_exams; a thi_attempts; dl timestamptz;
begin
  select * into e from thi_exams where room_code = upper(trim(p_code));
  if not found then raise exception 'Không có phòng thi mã %', upper(trim(p_code)); end if;
  if not thi_room_open(e) then raise exception 'Phòng thi chưa mở hoặc đã đóng.'; end if;
  if length(trim(coalesce(p_name, ''))) < 2 then raise exception 'Nhập họ và tên.'; end if;
  dl := now() + make_interval(mins => e.duration_min);
  if e.close_at is not null and e.close_at < dl then dl := e.close_at; end if;
  insert into thi_attempts (exam_id, student_name, class_name, deadline)
  values (e.id, left(trim(p_name), 80), left(trim(coalesce(p_class, '')), 20), dl)
  returning * into a;
  return jsonb_build_object('attempt', a.id, 'token', a.token, 'deadline', a.deadline, 'now', now(), 'paper', thi_paper(e));
end $$;

-- Mở lại bài đang làm (tải lại trang / mất mạng)
create or replace function thi_resume(p_attempt uuid, p_token text) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare a thi_attempts; e thi_exams;
begin
  select * into a from thi_attempts where id = p_attempt and token = p_token;
  if not found then raise exception 'Không tìm thấy bài làm.'; end if;
  select * into e from thi_exams where id = a.exam_id;
  return jsonb_build_object('attempt', a.id, 'token', a.token, 'deadline', a.deadline, 'now', now(),
    'submitted', a.submitted_at is not null, 'answers', a.answers, 'paper', thi_paper(e));
end $$;

-- Lưu tạm câu trả lời (mỗi lần học sinh chọn) + số lần rời khỏi trang
create or replace function thi_save(p_attempt uuid, p_token text, p_answers jsonb, p_tabs int default null) returns boolean
language plpgsql volatile security definer set search_path = public as $$
begin
  update thi_attempts set answers = coalesce(p_answers, answers), tab_switches = greatest(tab_switches, coalesce(p_tabs, 0))
  where id = p_attempt and token = p_token and submitted_at is null and now() <= deadline + interval '2 minutes';
  return found;
end $$;

-- Nộp bài: chấm trên máy chủ, trả kết quả theo chế độ giáo viên chọn
create or replace function thi_submit(p_attempt uuid, p_token text, p_answers jsonb, p_tabs int default null) returns jsonb
language plpgsql volatile security definer set search_path = public as $$
declare
  a thi_attempts; e thi_exams; q jsonb; s numeric; total numeric := 0; mx numeric := 0; det jsonb := '{}'::jsonb;
  ans jsonb; has_essay boolean := false;
begin
  select * into a from thi_attempts where id = p_attempt and token = p_token for update;
  if not found then raise exception 'Không tìm thấy bài làm.'; end if;
  select * into e from thi_exams where id = a.exam_id;
  if a.submitted_at is null then
    -- quá hạn quá 2 phút (mất mạng, cố tình nộp muộn): giữ câu trả lời đã lưu lần cuối, không nhận câu trả lời mới
    ans := case when now() <= a.deadline + interval '2 minutes' then coalesce(p_answers, a.answers) else a.answers end;
    for q in select * from jsonb_array_elements(e.questions) loop
      mx := mx + coalesce((q->>'points')::numeric, 0);
      if q->>'part' = 'essay' then has_essay := true; continue; end if;
      s := thi_score_q(q, ans -> (q->>'id'), e.scoring);
      det := det || jsonb_build_object(q->>'id', s);
      total := total + s;
    end loop;
    update thi_attempts set answers = ans, detail = det, score = round(total, 2), max_score = mx, submitted_at = now(),
      tab_switches = greatest(tab_switches, coalesce(p_tabs, 0))
    where id = a.id returning * into a;
  end if;
  if e.show_result = 'none' then
    return jsonb_build_object('submitted', true, 'show', 'none');
  end if;
  has_essay := exists (select 1 from jsonb_array_elements(e.questions) as x(qq) where qq->>'part' = 'essay');
  return jsonb_build_object(
    'submitted', true, 'show', e.show_result, 'score', a.score, 'max', a.max_score, 'has_essay', has_essay,
    'detail', a.detail, 'answers', a.answers,
    'key', case when e.show_result = 'full' then e.questions else null end
  );
end $$;

-- Quyền gọi hàm: học sinh (anon) chỉ gọi được các hàm thi_room / thi_start / thi_resume / thi_save / thi_submit
revoke all on function thi_room(text), thi_start(text, text, text), thi_resume(uuid, text), thi_save(uuid, text, jsonb, int), thi_submit(uuid, text, jsonb, int) from public;
grant execute on function thi_room(text), thi_start(text, text, text), thi_resume(uuid, text), thi_save(uuid, text, jsonb, int), thi_submit(uuid, text, jsonb, int) to anon, authenticated;
revoke all on function thi_paper(thi_exams) from public, anon;
