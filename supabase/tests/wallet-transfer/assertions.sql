\set ON_ERROR_STOP on
SET request.jwt.claim.role = 'service_role';
INSERT INTO auth.users(id,email,created_at) VALUES
 ('00000000-0000-0000-0000-000000000001','sender1@test.local',now()-interval '48 hours'),
 ('00000000-0000-0000-0000-000000000002','recipient1@test.local',now()-interval '48 hours'),
 ('00000000-0000-0000-0000-000000000003','sender2@test.local',now()-interval '48 hours'),
 ('00000000-0000-0000-0000-000000000004','recipient2@test.local',now()-interval '48 hours'),
 ('00000000-0000-0000-0000-000000000005','sender3@test.local',now()-interval '48 hours'),
 ('00000000-0000-0000-0000-000000000006','recipient3@test.local',now()-interval '48 hours'),
 ('00000000-0000-0000-0000-000000000007','young@test.local',now()-interval '2 hours'),
 ('00000000-0000-0000-0000-000000000008','recipient4@test.local',now()-interval '48 hours'),
 ('00000000-0000-0000-0000-000000000009','risk@test.local',now()-interval '48 hours'),
 ('00000000-0000-0000-0000-000000000010','recipient5@test.local',now()-interval '48 hours'),
 ('00000000-0000-0000-0000-000000000011','foreign@test.local',now()-interval '48 hours'),
 ('00000000-0000-0000-0000-000000000012','recipient6@test.local',now()-interval '48 hours'),
 ('00000000-0000-0000-0000-000000000013','ng_missing_location@test.local',now()-interval '48 hours'),
 ('00000000-0000-0000-0000-000000000014','recipient7@test.local',now()-interval '48 hours');
INSERT INTO public.profiles(user_id,full_name,profession,state_name,lga_name,country_code,risk_score,wallet_balance,balance_withdrawable,balance_non_withdrawable)
SELECT id,'Test User','Designer','Lagos','Ikeja','NG',0,100,100,0 FROM auth.users
WHERE id = '00000000-0000-0000-0000-000000000001';
INSERT INTO public.profiles(user_id,full_name,profession,state_name,lga_name,country_code,risk_score,wallet_balance,balance_withdrawable,balance_non_withdrawable)
VALUES
 ('00000000-0000-0000-0000-000000000002','Recipient 1','Designer',null,null,'US',0,0,0,0),
 ('00000000-0000-0000-0000-000000000003','Sender 2','Designer','Lagos','Ikeja','NG',0,100,0,100),
 ('00000000-0000-0000-0000-000000000004','Recipient 2','Designer',null,null,'US',0,0,0,0),
 ('00000000-0000-0000-0000-000000000005','Sender 3','Designer','Lagos','Ikeja','NG',0,100,60,40),
 ('00000000-0000-0000-0000-000000000006','Recipient 3','Designer',null,null,'GB',0,0,0,0),
 ('00000000-0000-0000-0000-000000000007','Young','Designer','Lagos','Ikeja','NG',0,100,100,0),
 ('00000000-0000-0000-0000-000000000008','Recipient 4','Designer',null,null,'US',0,0,0,0),
 ('00000000-0000-0000-0000-000000000009','Risky','Designer','Lagos','Ikeja','NG',21,100,100,0),
 ('00000000-0000-0000-0000-000000000010','Recipient 5','Designer',null,null,'US',0,0,0,0),
 ('00000000-0000-0000-0000-000000000011','Foreign','Designer',null,null,'US',20,100,100,0),
 ('00000000-0000-0000-0000-000000000012','Recipient 6','Designer',null,null,'GB',0,0,0,0),
 ('00000000-0000-0000-0000-000000000013','NG Missing Location','Designer',null,null,'NG',0,100,100,0),
 ('00000000-0000-0000-0000-000000000014','Recipient 7','Designer',null,null,'US',0,0,0,0);
INSERT INTO public.user_secrets(user_id,transaction_pin_hash)
SELECT id, public.crypt('1234', public.gen_salt('bf')) FROM auth.users;
DO $$
DECLARE r jsonb;
BEGIN
 r:=public.transfer_funds('00000000-0000-0000-0000-000000000001','recipient1@test.local',30,'1234');
 IF NOT coalesce((r->>'success')::boolean,false) THEN RAISE EXCEPTION 'withdrawable transfer failed: %',r; END IF;
 IF (SELECT balance_withdrawable FROM public.profiles WHERE user_id='00000000-0000-0000-0000-000000000002') <> 30 THEN RAISE EXCEPTION 'withdrawable classification mismatch'; END IF;
 r:=public.transfer_funds('00000000-0000-0000-0000-000000000003','recipient2@test.local',30,'1234');
 IF NOT coalesce((r->>'success')::boolean,false) THEN RAISE EXCEPTION 'non-withdrawable transfer failed: %',r; END IF;
 IF (SELECT balance_non_withdrawable FROM public.profiles WHERE user_id='00000000-0000-0000-0000-000000000004') <> 30 THEN RAISE EXCEPTION 'non-withdrawable classification mismatch'; END IF;
 r:=public.transfer_funds('00000000-0000-0000-0000-000000000005','recipient3@test.local',80,'1234');
 IF NOT coalesce((r->>'success')::boolean,false) THEN RAISE EXCEPTION 'mixed transfer failed: %',r; END IF;
 IF (SELECT balance_withdrawable FROM public.profiles WHERE user_id='00000000-0000-0000-0000-000000000006') <> 60
    OR (SELECT balance_non_withdrawable FROM public.profiles WHERE user_id='00000000-0000-0000-0000-000000000006') <> 20 THEN RAISE EXCEPTION 'mixed classification mismatch'; END IF;
 r:=public.transfer_funds('00000000-0000-0000-0000-000000000007','recipient4@test.local',10,'1234');
 IF coalesce((r->>'success')::boolean,false) THEN RAISE EXCEPTION 'account under 24h was allowed'; END IF;
 r:=public.transfer_funds('00000000-0000-0000-0000-000000000009','recipient5@test.local',10,'1234');
 IF coalesce((r->>'success')::boolean,false) THEN RAISE EXCEPTION 'risk score 21 was allowed'; END IF;
 r:=public.transfer_funds('00000000-0000-0000-0000-000000000011','recipient6@test.local',10,'1234');
 IF NOT coalesce((r->>'success')::boolean,false) THEN RAISE EXCEPTION 'foreign account with risk score 20 and no Nigerian state/LGA was blocked: %',r; END IF;
 r:=public.transfer_funds('00000000-0000-0000-0000-000000000013','recipient7@test.local',10,'1234');
 IF coalesce((r->>'success')::boolean,false) THEN RAISE EXCEPTION 'Nigerian account missing state/LGA was allowed'; END IF;
 RAISE NOTICE 'PASS: balance classification, 24h, risk threshold, Nigerian location, and foreign profile cases';
END $$;
