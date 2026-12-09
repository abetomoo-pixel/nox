-- 0294_payslips_visibility_280（番号＝小さい物の 0295〜0299 の 1 番目・積む順は E-2 → E-3 → F → T → 小さい物＝0283〜0294 の後。前の下書き＝S/j_280_payslip の 0Xxx と本体の文は 1 字も違わない）
--   ★載せ直し（12/8 夜・載せ直しの担当）：番号を 0295 → 0294 に取り直した（積む順 E-3 版 2＝0290・F 版 2＝0291・T 版 2＝0292／0293 の後）。数の前提は 567・141・162（E-3・F・T の後）に取り直した（下の「12/8 17:57・E-1 の後」の字は元の版の物）。本文は 1 字も変えていない。
-- 280（裁定588・裁定492-4 の保留を解く）：給与明細を「表示しない」（stores.settings_json.payslip_visibility が 'off' か無い）店では、
--   キャスト本人も payslips を読めない。読む許しの決まり（payslips_select）の側で店の設定を見る。
-- 翻訳元：0016_f2c_payroll_schema_finalize.sql:181-188（payslips_select）。変えるのは cast の枝だけ＝owner／manager／staff の行は今のまま。
--   既定（キーが無い・字が違う）は 'off'＝画面の mineSettingsOf（lib/nox/store/mine-settings.ts の MINE_SETTINGS_DEFAULT）と同じ。
--   'net_only'（手取りと期のみ）は行ごと読める（列の出し分けは画面の側のまま＝この mig の外）。
-- 既存の行を書き換えない（ポリシーの作り直しだけ＝裁定497-8 の控えは対象外）。
-- 数の前提：本番の今（12/8 17:57・E-1 の後）関数 567・表 141・ポリシー 162（pg_policy の全件）＝この mig の後も同じ（drop＋create）。★0283〜0294 を先に当てると数が動く＝当てる直前に事前確認の info の数で検証の v7〜v9 を張り替える。
-- 事前確認：0294_payslips_visibility_280_pre.sql／検証：0294_payslips_visibility_280_verify.sql（先頭に貼り先証明）。
--   検証の要旨：select 'nox-project-proof', count(*) from public.orgs; → payslips_select に payslip_visibility の字・payslips のポリシー 1 本・関数 567・表 141・ポリシー 162・RLS 有効・authenticated は SELECT だけ。

begin;

drop policy if exists payslips_select on public.payslips;
create policy payslips_select on public.payslips
  for select to authenticated
  using (
    org_id = public.auth_org_id()
    and (public.auth_role() = 'owner' or store_id = public.auth_store_id())
    and public.auth_role() <> 'staff'
    and (
      public.auth_role() <> 'cast'
      or (
        cast_id = public.auth_cast_id()
        -- ★280：店が給与明細を本人に出している時だけ（'net_only'／'detail'）。'off'・キーなし・ほかの字は読めない。
        and exists (
          select 1 from public.stores s
          where s.id = payslips.store_id
            and coalesce(s.settings_json->>'payslip_visibility', 'off') in ('net_only', 'detail')
        )
      )
    )
  );

-- grant は変えない（0016 の revoke all → grant select to authenticated のまま）。

commit;
