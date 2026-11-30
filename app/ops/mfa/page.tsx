// ★運営コンソール 版 1（夜便 2026-11-20 N5）: /ops/mfa＝認証アプリの登録（初回）か 6 桁の確かめ（2 回目から）。
//   requireOperatorPage({ allowMfa: true })＝未ログイン→/ops/login・運営者でない→404・aal1 の運営者だけこの画面・aal2 なら /ops へ。
// ★裁定559 の小さい直し: ?next=（戻り先）を opsNextOf に通す。通った時だけ、済んでいればそこへ・ログインへ戻す時も運ぶ・欄にも渡す。通らなければ今までどおり /ops。
import { redirect } from "next/navigation";
import { operatorGate, requireOperatorPage } from "@/lib/nox/ops/require-operator";
import { opsLandOf, opsNextOf } from "@/lib/nox/ops/ops-next";
import OpsMfaForm from "./mfa-form";

export const dynamic = "force-dynamic";

export default async function OpsMfaPage({ searchParams }: { searchParams: Promise<{ next?: string | string[] }> }) {
  const next = opsNextOf((await searchParams).next);
  await requireOperatorPage({ allowMfa: true, next });
  const { gate } = await operatorGate();
  if (gate === "ok") redirect(opsLandOf(next));
  return <OpsMfaForm next={next} />;
}
