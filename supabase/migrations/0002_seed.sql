-- =====================================================================
-- 초기 기준정보 (필요에 따라 수정하여 사용)
-- =====================================================================

-- 회계기간: 올해 ~ 내년 12개월씩
insert into public.fiscal_periods (fiscal_year, period_no, start_date, end_date)
select extract(year from d)::int,
       extract(month from d)::int,
       d::date,
       (d + interval '1 month - 1 day')::date
  from generate_series(
         date_trunc('year', now())::date,
         (date_trunc('year', now()) + interval '1 year 11 month')::date,
         interval '1 month') as d
on conflict (fiscal_year, period_no) do nothing;

-- 구분회계 단위
insert into public.segments (code, name, kind, sort_order, description) values
  ('HSR', '고속철도', 'business', 10, '고속철도 건설·시설관리'),
  ('GEN', '일반철도', 'business', 20, '일반철도 건설·시설관리'),
  ('MET', '광역철도', 'business', 30, '광역철도 건설·시설관리'),
  ('ENT', '수탁사업', 'business', 40, '위·수탁 사업'),
  ('SUB', '부대사업', 'business', 50, '역세권 개발·임대 등 부대사업'),
  ('COM', '본사공통', 'common', 90, '본사 공통비 집계 단위 (배부 대상)')
on conflict (code) do nothing;

-- 배부기준
insert into public.allocation_rules (code, name, basis, description, is_default) values
  ('R-HEAD', '인원비율', 'headcount', '단위별 정원(인원수) 기준 배부', true),
  ('R-REV',  '수익비율', 'revenue', '단위별 수익 비중 기준 배부', false),
  ('R-ASSET','자산비율', 'asset', '단위별 유형자산 장부가액 기준 배부', false)
on conflict (code) do nothing;

-- 기본 배부비율 (fiscal_year = 0 : 모든 연도 기본값) — 예시 값
insert into public.allocation_ratios (rule_id, fiscal_year, segment_id, driver_value)
select r.id, 0, s.id, v.driver
  from (values
    ('R-HEAD', 'HSR', 320), ('R-HEAD', 'GEN', 410), ('R-HEAD', 'MET', 150), ('R-HEAD', 'ENT', 80), ('R-HEAD', 'SUB', 40),
    ('R-REV',  'HSR', 55),  ('R-REV',  'GEN', 25),  ('R-REV',  'MET', 10),  ('R-REV',  'ENT', 6),  ('R-REV',  'SUB', 4),
    ('R-ASSET','HSR', 60),  ('R-ASSET','GEN', 28),  ('R-ASSET','MET', 9),   ('R-ASSET','ENT', 1),  ('R-ASSET','SUB', 2)
  ) as v(rule_code, seg_code, driver)
  join public.allocation_rules r on r.code = v.rule_code
  join public.segments s on s.code = v.seg_code
on conflict (rule_id, fiscal_year, segment_id) do nothing;

-- 계정과목 (예시 계정체계)
insert into public.accounts (code, name, type, category, sort_order) values
  -- 자산
  ('1100', '현금및현금성자산', 'asset', '유동자산', 110),
  ('1200', '미수금', 'asset', '유동자산', 120),
  ('1300', '선급금', 'asset', '유동자산', 130),
  ('1500', '토지', 'asset', '비유동자산', 150),
  ('1510', '건물', 'asset', '비유동자산', 151),
  ('1520', '구축물(철도시설)', 'asset', '비유동자산', 152),
  ('1530', '건설중인자산', 'asset', '비유동자산', 153),
  ('1590', '감가상각누계액', 'asset', '비유동자산', 159),
  -- 부채
  ('2100', '미지급금', 'liability', '유동부채', 210),
  ('2200', '예수금', 'liability', '유동부채', 220),
  ('2300', '선수금', 'liability', '유동부채', 230),
  ('2500', '장기차입금', 'liability', '비유동부채', 250),
  ('2510', '철도시설채권', 'liability', '비유동부채', 251),
  ('2600', '퇴직급여충당부채', 'liability', '비유동부채', 260),
  -- 자본
  ('3100', '자본금', 'equity', '자본', 310),
  ('3200', '자본잉여금', 'equity', '자본', 320),
  ('3300', '이익잉여금', 'equity', '자본', 330),
  -- 수익
  ('4100', '철도시설사용료수익', 'revenue', '영업수익', 410),
  ('4200', '수탁사업수익', 'revenue', '영업수익', 420),
  ('4300', '부대사업수익', 'revenue', '영업수익', 430),
  ('4400', '정부보조금수익', 'revenue', '영업수익', 440),
  ('4900', '이자수익', 'revenue', '영업외수익', 490),
  ('4910', '기타영업외수익', 'revenue', '영업외수익', 491),
  -- 비용
  ('5100', '급여', 'expense', '인건비', 510),
  ('5110', '퇴직급여', 'expense', '인건비', 511),
  ('5120', '복리후생비', 'expense', '인건비', 512),
  ('5200', '시설유지보수비', 'expense', '경비', 520),
  ('5210', '감가상각비', 'expense', '경비', 521),
  ('5220', '지급수수료', 'expense', '경비', 522),
  ('5230', '임차료', 'expense', '경비', 523),
  ('5240', '세금과공과', 'expense', '경비', 524),
  ('5250', '전산운영비', 'expense', '경비', 525),
  ('5260', '여비교통비', 'expense', '경비', 526),
  ('5270', '소모품비', 'expense', '경비', 527),
  ('5290', '기타경비', 'expense', '경비', 529),
  ('5900', '이자비용', 'expense', '영업외비용', 590),
  ('5910', '기타영업외비용', 'expense', '영업외비용', 591)
on conflict (code) do nothing;

-- 계정별 배부기준 지정 (미지정 계정은 기본 배부기준 사용)
update public.accounts a
   set allocation_rule_id = r.id
  from public.allocation_rules r
 where r.code = 'R-ASSET' and a.code in ('5210', '5200');

update public.accounts a
   set allocation_rule_id = r.id
  from public.allocation_rules r
 where r.code = 'R-REV' and a.code in ('5900', '4900');
