-- 라이프플랜 AI — 시드 (데모 계정·데모 고객)
--
-- 적용: Supabase 대시보드 → SQL Editor 에 붙여넣고 실행.
--       migrations/0001_init.sql 을 먼저 적용해야 합니다.
--
-- **반복 실행해도 중복되지 않습니다.**
--   users:   username 이 unique 이므로 on conflict do nothing
--   clients: (owner_user_id, id) 가 PK 이므로 on conflict do update
--
-- 비밀번호는 평문으로 저장하지 않습니다. 아래 해시는 Node crypto.scrypt 로 만든
-- 것이고 형식은 scrypt$N$r$p$salt$hash 입니다 (lib/db/password.ts 와 같은 형식).
-- 데모 계정: 아이디 1234 / 비밀번호 1234

-- ---------------------------------------------------------------------------
-- 1. 데모 계정
-- ---------------------------------------------------------------------------
insert into public.users (username, password_hash)
values ('1234', 'scrypt$16384$8$1$UAF63NCgVX61/PmRZunt/A==$Cx9k4FM/OQa7wgwKtj7oSWArNRSoG7i68wXN55HedpULJy0WJae+2RYPOMAuo1FBqaP0fcS3noZ2OBbji5qlPg==')
on conflict (username) do nothing;

-- ---------------------------------------------------------------------------
-- 2. 데모 고객 (김OO 부부 LP-2026-0004) — 데모 계정 소유
-- ---------------------------------------------------------------------------
-- record 는 앱의 sampleClient() 값을 그대로 옮긴 것입니다 (재무목표 포함).
insert into public.clients (id, owner_user_id, record)
select
  'LP-2026-0004',
  u.id,
  '{"id":"LP-2026-0004","name":"김OO 부부","notes":"결혼 · 첫 집 마련 · 두 자녀 · 노후 준비","isExample":true,"createdAt":"2026-10-28T00:00:00.000Z","updatedAt":"2026-10-28T00:00:00.000Z","input":{"남편나이":32,"아내나이":31,"결혼까지개월":6,"시작연도":2027,"남편세전연봉":50000000,"남편비과세":0,"남편회사규모":"100-299인","남편학력":"대졸이상","남편성별":"남","남편상승률수동":null,"아내월봉급":2773700,"교직수당":250000,"담임수당":200000,"정액급식비":160000,"정근수당지급률":0.25,"정근수당가산금":50000,"명절휴가비율":0.6,"성과상여금":3760400,"아내호봉2026":14,"아내임용연도":2021,"보수인상률2027":0.039,"보수인상률2028이후":0.0237,"국민연금요율":0.0475,"국민연금상한":6590000,"건강보험요율":0.03595,"장기요양요율":0.1314,"고용보험요율":0.009,"공무원연금요율":0.09,"지방소득세율":0.1,"결혼비용":50000000,"남편결혼전생활비":1700000,"아내결혼전생활비":1500000,"물가상승률":0.02,"남편예금":60000000,"남편투자자산":40000000,"남편청약저축":2000000,"아내공제회":25000000,"아내예금":15000000,"축의금":10000000,"비상자금":10000000,"양가증여":30000000,"희망매매가":1400000000,"전세가율":0.5092,"전월세전환율":0.047,"반전세보증금":300000000,"갱신인상률":0.05,"전세대출금리":0.0435,"신용대출금리":0.0633,"주담대금리":0.0466,"신용대출상환기간":5,"주담대만기":30,"전세대출한도비율":0.8,"SGI전세최대":500000000,"HUG전세최대":240000000,"주담대한도":600000000,"생애최초LTV":0.7,"DSR한도":0.4,"스트레스금리":0.03,"취득세율":0.033,"신용대출한도배수":1,"자녀수":2,"첫째출생연도":2028,"둘째출생연도":2030,"출생월":3,"육아휴직상한1_3":2500000,"육아휴직상한4_6":2000000,"육아휴직상한7이후":1600000,"부모급여0세":1000000,"부모급여1세":500000,"아동수당":100000,"첫만남첫째":2000000,"첫만남둘째":3000000},"initialInput":{"남편나이":32,"아내나이":31,"결혼까지개월":6,"시작연도":2027,"남편세전연봉":50000000,"남편비과세":0,"남편회사규모":"100-299인","남편학력":"대졸이상","남편성별":"남","남편상승률수동":null,"아내월봉급":2773700,"교직수당":250000,"담임수당":200000,"정액급식비":160000,"정근수당지급률":0.25,"정근수당가산금":50000,"명절휴가비율":0.6,"성과상여금":3760400,"아내호봉2026":14,"아내임용연도":2021,"보수인상률2027":0.039,"보수인상률2028이후":0.0237,"국민연금요율":0.0475,"국민연금상한":6590000,"건강보험요율":0.03595,"장기요양요율":0.1314,"고용보험요율":0.009,"공무원연금요율":0.09,"지방소득세율":0.1,"결혼비용":50000000,"남편결혼전생활비":1700000,"아내결혼전생활비":1500000,"물가상승률":0.02,"남편예금":60000000,"남편투자자산":40000000,"남편청약저축":2000000,"아내공제회":25000000,"아내예금":15000000,"축의금":10000000,"비상자금":10000000,"양가증여":30000000,"희망매매가":1400000000,"전세가율":0.5092,"전월세전환율":0.047,"반전세보증금":300000000,"갱신인상률":0.05,"전세대출금리":0.0435,"신용대출금리":0.0633,"주담대금리":0.0466,"신용대출상환기간":5,"주담대만기":30,"전세대출한도비율":0.8,"SGI전세최대":500000000,"HUG전세최대":240000000,"주담대한도":600000000,"생애최초LTV":0.7,"DSR한도":0.4,"스트레스금리":0.03,"취득세율":0.033,"신용대출한도배수":1,"자녀수":2,"첫째출생연도":2028,"둘째출생연도":2030,"출생월":3,"육아휴직상한1_3":2500000,"육아휴직상한4_6":2000000,"육아휴직상한7이후":1600000,"부모급여0세":1000000,"부모급여1세":500000,"아동수당":100000,"첫만남첫째":2000000,"첫만남둘째":3000000},"settings":{"selected":"반전세","대환적용":true,"대환금리":0.025,"투자수익률":0.03,"노후충격":false,"생활수준":"적정","생활비방식":"직전70","보수적연금":false,"퇴직급여반영":true,"퇴직연금설정":{"유형":"DC","적립률":0.08333333333333333,"수익률":0.03},"연금override":{"국민":null,"공무원":null}},"checklist":{},"informationChecks":{},"goals":[{"id":"goal-marriage","selected":true,"title":"결혼","targetDate":"2027","targetAmount":50000000,"priority":"high","status":"confirmed","source":{"kind":"manual","label":"고객 확정 금액"},"notes":"예식·예물·혼수·여행 합계로 확정된 금액입니다.","type":"marriage","details":{"결혼서비스비용":null,"혼수예물":null,"신혼여행":null,"기타비용":null}},{"id":"goal-childcare","selected":true,"title":"자녀 출산·양육","targetDate":"2028","targetAmount":null,"priority":"high","status":"draft","source":{"kind":"manual","label":"연령별 양육비 표 기준"},"notes":"출산 시점은 가정값입니다. 고객 확인이 필요합니다.","type":"childcare","details":{"자녀수":2,"출산예정연도":[2028,2030],"월양육비직접설정":false,"월양육비":null}},{"id":"goal-housing","selected":true,"title":"내 집 마련","targetDate":"2027","targetAmount":1400000000,"priority":"high","status":"draft","source":{"kind":"manual","label":"고객 희망 가격"},"notes":"매수·전세·반전세·월세를 같은 기준으로 비교합니다.","type":"housing","details":{"지역":"서울특별시","단지":"","전용면적":null,"거래유형":"매매"}},{"id":"goal-vehicle","selected":false,"title":"자동차 구매","targetDate":null,"targetAmount":null,"priority":"medium","status":"draft","source":{"kind":"manual","label":"직접 입력"},"notes":"","type":"vehicle","details":{"구분":"중고차","제조사":"","대표차명":"","모델":"","연식":null,"예상가격":null}},{"id":"goal-education","selected":false,"title":"자녀 교육","targetDate":null,"targetAmount":null,"priority":"medium","status":"draft","source":{"kind":"manual","label":"직접 입력"},"notes":"","type":"education","details":{}},{"id":"goal-retirement","selected":true,"title":"노후 준비","targetDate":"2059","targetAmount":null,"priority":"medium","status":"draft","source":{"kind":"manual","label":"노후 시나리오 계산 결과"},"notes":"연금 3층과 투자 수익률 시나리오로 점검합니다.","type":"retirement","details":{}},{"id":"goal-emergency","selected":false,"title":"비상자금 마련","targetDate":null,"targetAmount":null,"priority":"medium","status":"draft","source":{"kind":"manual","label":"직접 입력"},"notes":"","type":"emergency","details":{}},{"id":"goal-debt","selected":false,"title":"부채 상환","targetDate":null,"targetAmount":null,"priority":"medium","status":"draft","source":{"kind":"manual","label":"직접 입력"},"notes":"","type":"debt","details":{}},{"id":"goal-travel","selected":false,"title":"여행","targetDate":null,"targetAmount":null,"priority":"medium","status":"draft","source":{"kind":"manual","label":"직접 입력"},"notes":"","type":"travel","details":{}},{"id":"goal-startup","selected":false,"title":"창업","targetDate":null,"targetAmount":null,"priority":"medium","status":"draft","source":{"kind":"manual","label":"직접 입력"},"notes":"","type":"startup","details":{}}]}'::jsonb
from public.users u
where u.username = '1234'
on conflict (owner_user_id, id) do update
  set record = excluded.record,
      updated_at = now();

-- ---------------------------------------------------------------------------
-- 3. 확인
-- ---------------------------------------------------------------------------
-- 아래를 실행하면 계정 1개와 고객 1명이 보입니다.
--   select u.username, c.id, c.record->>'name' as client_name
--   from public.users u left join public.clients c on c.owner_user_id = u.id;
